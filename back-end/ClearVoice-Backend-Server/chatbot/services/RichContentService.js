// Rich Content Service - Handles file uploads, images, code blocks, and other rich content
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../logger.js';
import crypto from 'crypto';
import multer from 'multer';
import sharp from 'sharp';
import path from 'path';
import { promises as fs } from 'fs';

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

class RichContentService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Configure allowed file types and sizes
        this.allowedFileTypes = {
            images: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
            documents: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
            code: ['text/plain', 'application/json', 'application/javascript', 'text/html', 'text/css'],
            data: ['text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
        };
        
        this.maxFileSize = 50 * 1024 * 1024; // 50MB
        this.maxImageDimension = 4096; // Max width/height for images
        
        // Configure multer for temporary storage
        this.upload = multer({
            storage: multer.memoryStorage(),
            limits: {
                fileSize: this.maxFileSize
            },
            fileFilter: this.fileFilter.bind(this)
        });
    }

    /**
     * File filter for multer
     */
    fileFilter(req, file, cb) {
        const allAllowedTypes = Object.values(this.allowedFileTypes).flat();
        if (allAllowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error(`File type ${file.mimetype} not allowed`), false);
        }
    }

    /**
     * Upload and process a file
     * @param {Object} file - Multer file object
     * @param {String} userId - User ID
     * @param {Object} metadata - Additional metadata
     * @returns {Object} File information
     */
    async uploadFile(file, userId, metadata = {}) {
        try {
            const fileId = this.generateFileId();
            const fileExtension = path.extname(file.originalname).toLowerCase();
            const fileName = `${fileId}${fileExtension}`;
            
            let processedBuffer = file.buffer;
            let thumbnailBuffer = null;
            let fileMetadata = {
                originalName: file.originalname,
                mimeType: file.mimetype,
                size: file.size,
                ...metadata
            };

            // Process based on file type
            if (this.allowedFileTypes.images.includes(file.mimetype)) {
                const processed = await this.processImage(file.buffer);
                processedBuffer = processed.buffer;
                thumbnailBuffer = processed.thumbnail;
                fileMetadata = {
                    ...fileMetadata,
                    ...processed.metadata
                };
            } else if (this.allowedFileTypes.code.includes(file.mimetype)) {
                fileMetadata = {
                    ...fileMetadata,
                    ...await this.analyzeCodeFile(file.buffer, file.originalname)
                };
            }

            // Upload to Supabase Storage
            const { data: uploadData, error: uploadError } = await this.supabase.storage
                .from('chat-attachments')
                .upload(`${userId}/${fileName}`, processedBuffer, {
                    contentType: file.mimetype,
                    upsert: false
                });

            if (uploadError) throw uploadError;

            // Upload thumbnail if exists
            if (thumbnailBuffer) {
                await this.supabase.storage
                    .from('chat-attachments')
                    .upload(`${userId}/thumbnails/${fileName}`, thumbnailBuffer, {
                        contentType: 'image/jpeg',
                        upsert: false
                    });
                
                fileMetadata.thumbnailPath = `${userId}/thumbnails/${fileName}`;
            }

            // Store file record in database
            const fileRecord = {
                id: fileId,
                user_id: userId,
                file_name: file.originalname,
                file_path: uploadData.path,
                file_type: this.categorizeFileType(file.mimetype),
                mime_type: file.mimetype,
                size: file.size,
                metadata: fileMetadata,
                created_at: new Date().toISOString()
            };

            const { data, error } = await this.supabase
                .from('chat_attachments')
                .insert(fileRecord)
                .select()
                .single();

            if (error) throw error;

            logger.info('[RichContent] File uploaded', {
                fileId,
                userId,
                fileName: file.originalname,
                size: file.size
            });

            // Generate signed URL for access
            const { data: urlData } = await this.supabase.storage
                .from('chat-attachments')
                .createSignedUrl(uploadData.path, 3600); // 1 hour expiry

            return {
                ...data,
                url: urlData?.signedUrl
            };

        } catch (error) {
            logger.error('[RichContent] Error uploading file', {
                userId,
                fileName: file.originalname,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Process image file
     * @param {Buffer} buffer - Image buffer
     * @returns {Object} Processed image data
     */
    async processImage(buffer) {
        try {
            const image = sharp(buffer);
            const metadata = await image.metadata();
            
            // Resize if too large
            let processedImage = image;
            if (metadata.width > this.maxImageDimension || metadata.height > this.maxImageDimension) {
                processedImage = image.resize(this.maxImageDimension, this.maxImageDimension, {
                    fit: 'inside',
                    withoutEnlargement: true
                });
            }

            // Convert to efficient format
            processedImage = processedImage.jpeg({ quality: 85 });
            
            // Create thumbnail
            const thumbnail = await sharp(buffer)
                .resize(200, 200, { fit: 'cover' })
                .jpeg({ quality: 80 })
                .toBuffer();

            const processedBuffer = await processedImage.toBuffer();

            return {
                buffer: processedBuffer,
                thumbnail,
                metadata: {
                    width: metadata.width,
                    height: metadata.height,
                    format: metadata.format,
                    hasAlpha: metadata.hasAlpha,
                    isAnimated: metadata.pages ? metadata.pages > 1 : false
                }
            };

        } catch (error) {
            logger.error('[RichContent] Error processing image', {
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Analyze code file
     * @param {Buffer} buffer - File buffer
     * @param {String} filename - Original filename
     * @returns {Object} Code analysis
     */
    async analyzeCodeFile(buffer, filename) {
        try {
            const content = buffer.toString('utf-8');
            const lines = content.split('\n');
            const extension = path.extname(filename).toLowerCase();
            
            // Detect language
            const language = this.detectLanguage(extension, content);
            
            // Basic analysis
            const analysis = {
                language,
                lineCount: lines.length,
                characterCount: content.length,
                hasComments: this.detectComments(content, language),
                preview: lines.slice(0, 10).join('\n')
            };

            // Language-specific analysis
            if (language === 'javascript' || language === 'typescript') {
                analysis.imports = this.extractImports(content);
                analysis.exports = this.extractExports(content);
            }

            return analysis;

        } catch (error) {
            logger.error('[RichContent] Error analyzing code file', {
                filename,
                error: error.message
            });
            return {
                language: 'unknown',
                error: 'Failed to analyze'
            };
        }
    }

    /**
     * Detect programming language
     * @param {String} extension - File extension
     * @param {String} content - File content
     * @returns {String} Detected language
     */
    detectLanguage(extension, content) {
        const extensionMap = {
            '.js': 'javascript',
            '.ts': 'typescript',
            '.py': 'python',
            '.java': 'java',
            '.cpp': 'cpp',
            '.c': 'c',
            '.cs': 'csharp',
            '.go': 'go',
            '.rs': 'rust',
            '.php': 'php',
            '.rb': 'ruby',
            '.swift': 'swift',
            '.kt': 'kotlin',
            '.html': 'html',
            '.css': 'css',
            '.json': 'json',
            '.xml': 'xml',
            '.yaml': 'yaml',
            '.yml': 'yaml',
            '.sql': 'sql',
            '.sh': 'bash',
            '.md': 'markdown'
        };

        if (extensionMap[extension]) {
            return extensionMap[extension];
        }

        // Try to detect from content
        if (content.includes('#!/usr/bin/env python') || content.includes('import ')) {
            return 'python';
        }
        if (content.includes('const ') || content.includes('let ') || content.includes('function ')) {
            return 'javascript';
        }
        if (content.includes('interface ') || content.includes(': string') || content.includes(': number')) {
            return 'typescript';
        }

        return 'text';
    }

    /**
     * Detect if code has comments
     * @param {String} content - File content
     * @param {String} language - Programming language
     * @returns {Boolean} Has comments
     */
    detectComments(content, language) {
        const commentPatterns = {
            javascript: [/\/\/.+/g, /\/\*[\s\S]*?\*\//g],
            typescript: [/\/\/.+/g, /\/\*[\s\S]*?\*\//g],
            python: [/#.+/g, /'''[\s\S]*?'''/g, /"""[\s\S]*?"""/g],
            java: [/\/\/.+/g, /\/\*[\s\S]*?\*\//g],
            cpp: [/\/\/.+/g, /\/\*[\s\S]*?\*\//g],
            c: [/\/\/.+/g, /\/\*[\s\S]*?\*\//g]
        };

        const patterns = commentPatterns[language] || [/\/\/.+/g];
        return patterns.some(pattern => pattern.test(content));
    }

    /**
     * Extract imports from JavaScript/TypeScript
     * @param {String} content - File content
     * @returns {Array} Import statements
     */
    extractImports(content) {
        const imports = [];
        const importRegex = /import\s+(?:(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+)?['"]([^'"]+)['"]/g;
        let match;
        
        while ((match = importRegex.exec(content)) !== null) {
            imports.push(match[1]);
        }

        return [...new Set(imports)];
    }

    /**
     * Extract exports from JavaScript/TypeScript
     * @param {String} content - File content
     * @returns {Array} Export names
     */
    extractExports(content) {
        const exports = [];
        const exportRegex = /export\s+(?:default\s+)?(?:const|let|var|function|class|interface|type|enum)\s+(\w+)/g;
        let match;
        
        while ((match = exportRegex.exec(content)) !== null) {
            exports.push(match[1]);
        }

        return [...new Set(exports)];
    }

    /**
     * Categorize file type
     * @param {String} mimeType - MIME type
     * @returns {String} Category
     */
    categorizeFileType(mimeType) {
        for (const [category, types] of Object.entries(this.allowedFileTypes)) {
            if (types.includes(mimeType)) {
                return category;
            }
        }
        return 'other';
    }

    /**
     * Get file by ID
     * @param {String} fileId - File ID
     * @param {String} userId - User ID (for access control)
     * @returns {Object} File data with signed URL
     */
    async getFile(fileId, userId) {
        try {
            const { data, error } = await this.supabase
                .from('chat_attachments')
                .select('*')
                .eq('id', fileId)
                .single();

            if (error) throw error;

            // Check access control
            if (data.user_id !== userId && !data.is_public) {
                throw new Error('Access denied');
            }

            // Generate signed URL
            const { data: urlData } = await this.supabase.storage
                .from('chat-attachments')
                .createSignedUrl(data.file_path, 3600); // 1 hour expiry

            return {
                ...data,
                url: urlData?.signedUrl
            };

        } catch (error) {
            logger.error('[RichContent] Error getting file', {
                fileId,
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Delete file
     * @param {String} fileId - File ID
     * @param {String} userId - User ID (for access control)
     */
    async deleteFile(fileId, userId) {
        try {
            // Get file record
            const { data: file, error: fetchError } = await this.supabase
                .from('chat_attachments')
                .select('*')
                .eq('id', fileId)
                .eq('user_id', userId)
                .single();

            if (fetchError) throw fetchError;

            // Delete from storage
            const { error: deleteError } = await this.supabase.storage
                .from('chat-attachments')
                .remove([file.file_path]);

            if (deleteError) throw deleteError;

            // Delete thumbnail if exists
            if (file.metadata?.thumbnailPath) {
                await this.supabase.storage
                    .from('chat-attachments')
                    .remove([file.metadata.thumbnailPath]);
            }

            // Delete database record
            const { error: dbError } = await this.supabase
                .from('chat_attachments')
                .delete()
                .eq('id', fileId);

            if (dbError) throw dbError;

            logger.info('[RichContent] File deleted', {
                fileId,
                userId
            });

        } catch (error) {
            logger.error('[RichContent] Error deleting file', {
                fileId,
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Format code block for display
     * @param {String} code - Code content
     * @param {String} language - Programming language
     * @returns {Object} Formatted code block
     */
    formatCodeBlock(code, language = 'text') {
        return {
            type: 'code',
            language,
            content: code,
            lineNumbers: true,
            theme: 'dark', // or 'light' based on user preference
            copyButton: true
        };
    }

    /**
     * Parse message content for rich content
     * @param {String} content - Message content
     * @returns {Array} Parsed content blocks
     */
    parseRichContent(content) {
        const blocks = [];
        const codeBlockRegex = /```(\w+)?\n([\s\S]*?)```/g;
        const imageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
        const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
        
        let lastIndex = 0;
        let match;

        // Parse code blocks
        while ((match = codeBlockRegex.exec(content)) !== null) {
            // Add text before code block
            if (match.index > lastIndex) {
                blocks.push({
                    type: 'text',
                    content: content.slice(lastIndex, match.index).trim()
                });
            }

            // Add code block
            blocks.push(this.formatCodeBlock(match[2], match[1] || 'text'));
            lastIndex = match.index + match[0].length;
        }

        // Add remaining text
        if (lastIndex < content.length) {
            const remainingText = content.slice(lastIndex);
            
            // Parse images and links in remaining text
            let textWithMedia = remainingText;
            
            // Replace images
            textWithMedia = textWithMedia.replace(imageRegex, (match, alt, url) => {
                blocks.push({
                    type: 'image',
                    alt,
                    url,
                    inline: false
                });
                return '';
            });

            // Replace links
            textWithMedia = textWithMedia.replace(linkRegex, (match, text, url) => {
                return `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
            });

            if (textWithMedia.trim()) {
                blocks.push({
                    type: 'text',
                    content: textWithMedia.trim()
                });
            }
        }

        return blocks.length > 0 ? blocks : [{ type: 'text', content }];
    }

    /**
     * Generate file ID
     * @returns {String} File ID
     */
    generateFileId() {
        return `file_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    }

    /**
     * Get file statistics for a user
     * @param {String} userId - User ID
     * @returns {Object} File statistics
     */
    async getUserFileStats(userId) {
        try {
            const { data, error } = await this.supabase
                .from('chat_attachments')
                .select('size, file_type')
                .eq('user_id', userId);

            if (error) throw error;

            const stats = {
                totalFiles: data.length,
                totalSize: data.reduce((sum, file) => sum + file.size, 0),
                filesByType: {}
            };

            // Count files by type
            data.forEach(file => {
                stats.filesByType[file.file_type] = (stats.filesByType[file.file_type] || 0) + 1;
            });

            return stats;

        } catch (error) {
            logger.error('[RichContent] Error getting user file stats', {
                userId,
                error: error.message
            });
            throw error;
        }
    }
}

// Export singleton instance
export default new RichContentService();