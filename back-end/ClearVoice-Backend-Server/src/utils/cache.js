class SimpleCache {
    constructor() {
        this.cache = new Map();
    }

    generateKey(prefix, ...args) {
        return `${prefix}:${args.join(':')}`;
    }

    set(key, value, ttlSeconds = 120) {
        const expiresAt = Date.now() + (ttlSeconds * 1000);
        this.cache.set(key, {
            value,
            expiresAt
        });
    }

    get(key) {
        const cached = this.cache.get(key);
        
        if (!cached) {
            return null;
        }

        if (Date.now() > cached.expiresAt) {
            this.cache.delete(key);
            return null;
        }

        return cached.value;
    }

    delete(key) {
        this.cache.delete(key);
    }

    clear() {
        this.cache.clear();
    }

    invalidateByPrefix(prefix) {
        const keysToDelete = [];
        
        for (const [key] of this.cache.entries()) {
            if (key.startsWith(prefix)) {
                keysToDelete.push(key);
            }
        }

        keysToDelete.forEach(key => this.cache.delete(key));
        
        return keysToDelete.length;
    }

    getCacheStats() {
        let validEntries = 0;
        let expiredEntries = 0;
        const now = Date.now();

        for (const [, value] of this.cache.entries()) {
            if (now > value.expiresAt) {
                expiredEntries++;
            } else {
                validEntries++;
            }
        }

        return {
            totalEntries: this.cache.size,
            validEntries,
            expiredEntries
        };
    }

    startCleanupInterval(intervalSeconds = 300) {
        this.cleanupInterval = setInterval(() => {
            const now = Date.now();
            const keysToDelete = [];

            for (const [key, value] of this.cache.entries()) {
                if (now > value.expiresAt) {
                    keysToDelete.push(key);
                }
            }

            keysToDelete.forEach(key => this.cache.delete(key));

            if (keysToDelete.length > 0) {
                console.log(`[Cache] Cleaned up ${keysToDelete.length} expired entries`);
            }
        }, intervalSeconds * 1000);
    }

    stopCleanupInterval() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
    }
}

const globalCache = new SimpleCache();
globalCache.startCleanupInterval(300);

export { SimpleCache, globalCache };
