// Metrics Service - Provides observability with OpenTelemetry
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
const { Resource } = require('@opentelemetry/resources');
const { SemanticResourceAttributes } = require('@opentelemetry/semantic-conventions');
const { PrometheusExporter } = require('@opentelemetry/exporter-prometheus');
const { MeterProvider, PeriodicExportingMetricReader } = require('@opentelemetry/sdk-metrics');
const { trace, metrics, SpanStatusCode } = require('@opentelemetry/api');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');
const { OTLPMetricExporter } = require('@opentelemetry/exporter-metrics-otlp-http');
const { BatchSpanProcessor } = require('@opentelemetry/sdk-trace-base');
const logger = require('../../logger');

class MetricsService {
    constructor() {
        this.initialized = false;
        this.meters = {};
        this.counters = {};
        this.histograms = {};
        this.gauges = {};
        this.tracers = {};
    }

    /**
     * Initialize OpenTelemetry
     */
    async initialize() {
        if (this.initialized) return;

        try {
            // Create resource
            const resource = Resource.default().merge(
                new Resource({
                    [SemanticResourceAttributes.SERVICE_NAME]: 'clearvoice-ai-chat',
                    [SemanticResourceAttributes.SERVICE_VERSION]: process.env.APP_VERSION || '1.0.0',
                    [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]: process.env.NODE_ENV || 'development',
                    'service.namespace': 'clearvoice',
                    'service.instance.id': process.env.INSTANCE_ID || 'local'
                })
            );

            // Setup trace exporter
            const traceExporter = new OTLPTraceExporter({
                url: process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || 'http://localhost:4318/v1/traces',
                headers: {
                    'x-api-key': process.env.OTEL_API_KEY || ''
                }
            });

            // Setup metric exporters
            const metricExporter = new OTLPMetricExporter({
                url: process.env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT || 'http://localhost:4318/v1/metrics',
                headers: {
                    'x-api-key': process.env.OTEL_API_KEY || ''
                }
            });

            // Prometheus exporter for local metrics
            const prometheusExporter = new PrometheusExporter({
                port: parseInt(process.env.METRICS_PORT || '9464'),
                endpoint: '/metrics'
            });

            // Setup SDK
            const sdk = new NodeSDK({
                resource,
                traceExporter,
                instrumentations: [
                    getNodeAutoInstrumentations({
                        '@opentelemetry/instrumentation-fs': {
                            enabled: false // Disable fs instrumentation to reduce noise
                        }
                    })
                ]
            });

            // Initialize SDK
            await sdk.start();

            // Setup meter provider
            const meterProvider = new MeterProvider({
                resource,
                readers: [
                    new PeriodicExportingMetricReader({
                        exporter: metricExporter,
                        exportIntervalMillis: 30000 // 30 seconds
                    }),
                    prometheusExporter
                ]
            });

            metrics.setGlobalMeterProvider(meterProvider);

            // Initialize meters
            this.initializeMeters();

            this.initialized = true;
            logger.info('[Metrics] OpenTelemetry initialized successfully');

        } catch (error) {
            logger.error('[Metrics] Failed to initialize OpenTelemetry', {
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Initialize metric instruments
     */
    initializeMeters() {
        // Chat metrics
        const chatMeter = metrics.getMeter('chat-service', '1.0.0');
        
        // Counters
        this.counters.messages = chatMeter.createCounter('chat_messages_total', {
            description: 'Total number of chat messages',
            unit: 'messages'
        });

        this.counters.sessions = chatMeter.createCounter('chat_sessions_total', {
            description: 'Total number of chat sessions created',
            unit: 'sessions'
        });

        this.counters.toolCalls = chatMeter.createCounter('chat_tool_calls_total', {
            description: 'Total number of tool calls executed',
            unit: 'calls'
        });

        this.counters.errors = chatMeter.createCounter('chat_errors_total', {
            description: 'Total number of errors',
            unit: 'errors'
        });

        this.counters.tokens = chatMeter.createCounter('chat_tokens_total', {
            description: 'Total number of tokens used',
            unit: 'tokens'
        });

        // Histograms
        this.histograms.responseTime = chatMeter.createHistogram('chat_response_time', {
            description: 'Response time for chat completions',
            unit: 'milliseconds'
        });

        this.histograms.streamingTime = chatMeter.createHistogram('chat_streaming_time', {
            description: 'Time to stream complete response',
            unit: 'milliseconds'
        });

        this.histograms.firstTokenTime = chatMeter.createHistogram('chat_first_token_time', {
            description: 'Time to first token in streaming response',
            unit: 'milliseconds'
        });

        this.histograms.toolExecutionTime = chatMeter.createHistogram('chat_tool_execution_time', {
            description: 'Time to execute tool calls',
            unit: 'milliseconds'
        });

        this.histograms.messageLength = chatMeter.createHistogram('chat_message_length', {
            description: 'Length of chat messages',
            unit: 'characters'
        });

        // Gauges
        this.gauges.activeSessions = chatMeter.createObservableGauge('chat_active_sessions', {
            description: 'Number of active chat sessions'
        });

        this.gauges.activeConnections = chatMeter.createObservableGauge('chat_active_connections', {
            description: 'Number of active WebSocket connections'
        });

        this.gauges.memoryUsage = chatMeter.createObservableGauge('chat_memory_usage', {
            description: 'Memory usage of the chat service',
            unit: 'bytes'
        });

        this.gauges.queueSize = chatMeter.createObservableGauge('chat_queue_size', {
            description: 'Number of messages in processing queue'
        });

        // Set up gauge callbacks
        this.setupGaugeCallbacks();

        // System metrics
        const systemMeter = metrics.getMeter('system', '1.0.0');

        this.counters.httpRequests = systemMeter.createCounter('http_requests_total', {
            description: 'Total number of HTTP requests',
            unit: 'requests'
        });

        this.histograms.httpDuration = systemMeter.createHistogram('http_request_duration', {
            description: 'HTTP request duration',
            unit: 'milliseconds'
        });

        this.histograms.dbQueryDuration = systemMeter.createHistogram('db_query_duration', {
            description: 'Database query duration',
            unit: 'milliseconds'
        });
    }

    /**
     * Set up gauge callbacks for observable metrics
     */
    setupGaugeCallbacks() {
        // These would be populated by actual service state
        let activeSessions = 0;
        let activeConnections = 0;
        let queueSize = 0;

        this.gauges.activeSessions.addCallback((observableResult) => {
            observableResult.observe(activeSessions, {
                'service.name': 'chat'
            });
        });

        this.gauges.activeConnections.addCallback((observableResult) => {
            observableResult.observe(activeConnections, {
                'service.name': 'websocket'
            });
        });

        this.gauges.memoryUsage.addCallback((observableResult) => {
            const usage = process.memoryUsage();
            observableResult.observe(usage.heapUsed, {
                'memory.type': 'heap_used'
            });
            observableResult.observe(usage.rss, {
                'memory.type': 'rss'
            });
        });

        this.gauges.queueSize.addCallback((observableResult) => {
            observableResult.observe(queueSize, {
                'queue.name': 'messages'
            });
        });

        // Update methods for external use
        this.updateActiveSessions = (count) => { activeSessions = count; };
        this.updateActiveConnections = (count) => { activeConnections = count; };
        this.updateQueueSize = (count) => { queueSize = count; };
    }

    /**
     * Record a chat message
     * @param {Object} messageData - Message data
     */
    recordMessage(messageData) {
        const attributes = {
            'message.role': messageData.role,
            'message.type': messageData.type || 'text',
            'session.id': messageData.sessionId,
            'user.id': messageData.userId,
            'model': messageData.model || 'unknown'
        };

        this.counters.messages.add(1, attributes);

        if (messageData.length) {
            this.histograms.messageLength.record(messageData.length, attributes);
        }

        if (messageData.tokens) {
            this.counters.tokens.add(messageData.tokens, {
                ...attributes,
                'token.type': 'total'
            });
        }
    }

    /**
     * Record a chat session
     * @param {Object} sessionData - Session data
     */
    recordSession(sessionData) {
        this.counters.sessions.add(1, {
            'session.type': sessionData.type || 'default',
            'user.id': sessionData.userId,
            'organization.id': sessionData.organizationId
        });
    }

    /**
     * Record a tool call
     * @param {Object} toolData - Tool call data
     */
    recordToolCall(toolData) {
        const attributes = {
            'tool.name': toolData.name,
            'tool.status': toolData.status,
            'session.id': toolData.sessionId,
            'user.id': toolData.userId
        };

        this.counters.toolCalls.add(1, attributes);

        if (toolData.duration) {
            this.histograms.toolExecutionTime.record(toolData.duration, attributes);
        }
    }

    /**
     * Record an error
     * @param {Object} errorData - Error data
     */
    recordError(errorData) {
        this.counters.errors.add(1, {
            'error.type': errorData.type,
            'error.code': errorData.code,
            'error.severity': errorData.severity || 'error',
            'service.name': errorData.service || 'unknown'
        });
    }

    /**
     * Record response time
     * @param {Number} duration - Duration in milliseconds
     * @param {Object} attributes - Additional attributes
     */
    recordResponseTime(duration, attributes = {}) {
        this.histograms.responseTime.record(duration, attributes);
    }

    /**
     * Record streaming metrics
     * @param {Object} streamData - Streaming data
     */
    recordStreamingMetrics(streamData) {
        const attributes = {
            'model': streamData.model,
            'session.id': streamData.sessionId,
            'user.id': streamData.userId,
            'stream.status': streamData.status
        };

        if (streamData.totalTime) {
            this.histograms.streamingTime.record(streamData.totalTime, attributes);
        }

        if (streamData.firstTokenTime) {
            this.histograms.firstTokenTime.record(streamData.firstTokenTime, attributes);
        }
    }

    /**
     * Create a tracer for a component
     * @param {String} name - Component name
     * @returns {Object} Tracer instance
     */
    getTracer(name) {
        if (!this.tracers[name]) {
            this.tracers[name] = trace.getTracer(name, '1.0.0');
        }
        return this.tracers[name];
    }

    /**
     * Start a span for tracing
     * @param {String} name - Span name
     * @param {Object} options - Span options
     * @returns {Object} Span instance
     */
    startSpan(name, options = {}) {
        const tracer = this.getTracer(options.component || 'chat-service');
        return tracer.startSpan(name, options);
    }

    /**
     * Record HTTP request metrics
     * @param {Object} requestData - Request data
     */
    recordHttpRequest(requestData) {
        const attributes = {
            'http.method': requestData.method,
            'http.route': requestData.route,
            'http.status_code': requestData.statusCode,
            'http.status_class': Math.floor(requestData.statusCode / 100) + 'xx'
        };

        this.counters.httpRequests.add(1, attributes);

        if (requestData.duration) {
            this.histograms.httpDuration.record(requestData.duration, attributes);
        }
    }

    /**
     * Record database query metrics
     * @param {Object} queryData - Query data
     */
    recordDbQuery(queryData) {
        const attributes = {
            'db.operation': queryData.operation,
            'db.table': queryData.table,
            'db.status': queryData.status || 'success'
        };

        if (queryData.duration) {
            this.histograms.dbQueryDuration.record(queryData.duration, attributes);
        }
    }

    /**
     * Create a context for distributed tracing
     * @param {Object} headers - HTTP headers
     * @returns {Object} Context
     */
    extractContext(headers) {
        const propagator = trace.getPropagator();
        return propagator.extract(trace.context.active(), headers);
    }

    /**
     * Inject context for distributed tracing
     * @param {Object} headers - HTTP headers to inject into
     * @returns {Object} Headers with context
     */
    injectContext(headers = {}) {
        const propagator = trace.getPropagator();
        propagator.inject(trace.context.active(), headers);
        return headers;
    }

    /**
     * Wrap a function with tracing
     * @param {String} spanName - Name for the span
     * @param {Function} fn - Function to wrap
     * @param {Object} options - Options
     * @returns {Function} Wrapped function
     */
    wrapWithSpan(spanName, fn, options = {}) {
        const tracer = this.getTracer(options.component || 'chat-service');
        
        return async (...args) => {
            const span = tracer.startSpan(spanName, {
                attributes: options.attributes || {}
            });

            try {
                const result = await fn(...args);
                span.setStatus({ code: SpanStatusCode.OK });
                return result;
            } catch (error) {
                span.setStatus({
                    code: SpanStatusCode.ERROR,
                    message: error.message
                });
                span.recordException(error);
                throw error;
            } finally {
                span.end();
            }
        };
    }

    /**
     * Get current metrics snapshot
     * @returns {Object} Metrics snapshot
     */
    async getMetricsSnapshot() {
        // This would typically aggregate current metric values
        return {
            messages: {
                total: await this.getCounterValue('messages'),
                byRole: await this.getCounterValueByAttribute('messages', 'message.role')
            },
            sessions: {
                total: await this.getCounterValue('sessions'),
                active: this.activeSessions || 0
            },
            errors: {
                total: await this.getCounterValue('errors'),
                byType: await this.getCounterValueByAttribute('errors', 'error.type')
            },
            performance: {
                avgResponseTime: await this.getHistogramStats('responseTime'),
                avgFirstTokenTime: await this.getHistogramStats('firstTokenTime')
            },
            system: {
                memoryUsage: process.memoryUsage(),
                uptime: process.uptime()
            }
        };
    }

    /**
     * Helper to get counter value (mock implementation)
     * In production, this would query the metric backend
     */
    async getCounterValue(counterName) {
        // Mock implementation
        return Math.floor(Math.random() * 10000);
    }

    /**
     * Helper to get counter value by attribute (mock implementation)
     */
    async getCounterValueByAttribute(counterName, attribute) {
        // Mock implementation
        return {
            user: Math.floor(Math.random() * 5000),
            assistant: Math.floor(Math.random() * 5000),
            system: Math.floor(Math.random() * 100)
        };
    }

    /**
     * Helper to get histogram statistics (mock implementation)
     */
    async getHistogramStats(histogramName) {
        // Mock implementation
        return {
            mean: Math.random() * 1000,
            median: Math.random() * 800,
            p95: Math.random() * 2000,
            p99: Math.random() * 3000
        };
    }

    /**
     * Shutdown metrics collection
     */
    async shutdown() {
        try {
            await trace.getTracerProvider().shutdown();
            logger.info('[Metrics] OpenTelemetry shutdown complete');
        } catch (error) {
            logger.error('[Metrics] Error during shutdown', {
                error: error.message
            });
        }
    }
}

// Export singleton instance
export default new MetricsService();