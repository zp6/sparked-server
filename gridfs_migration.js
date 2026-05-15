/**
 * GridFS Migration Helper
 * Addresses issue #485: merge gridfs files with current implementation
 */

const { MongoClient, GridFSBucket } = require('mongodb');

class GridFSMigration {
    constructor(uri, dbName) {
        this.uri = uri;
        this.dbName = dbName;
        this.client = null;
        this.db = null;
        this.bucket = null;
    }

    async connect() {
        this.client = new MongoClient(this.uri);
        await this.client.connect();
        this.db = this.client.db(this.dbName);
        this.bucket = new GridFSBucket(this.db);
    }

    async uploadFile(filename, buffer, metadata = {}) {
        return new Promise((resolve, reject) => {
            const uploadStream = this.bucket.openUploadStream(filename, {
                metadata: { ...metadata, uploadedAt: new Date(), migratedFrom: 'local_storage' }
            });
            uploadStream.end(buffer);
            uploadStream.on('finish', () => resolve(uploadStream.id));
            uploadStream.on('error', reject);
        });
    }

    async downloadFile(fileId) {
        return new Promise((resolve, reject) => {
            const chunks = [];
            const downloadStream = this.bucket.openDownloadStream(fileId);
            downloadStream.on('data', chunk => chunks.push(chunk));
            downloadStream.on('end', () => resolve(Buffer.concat(chunks)));
            downloadStream.on('error', reject);
        });
    }

    async listFiles(filter = {}) {
        return await this.bucket.find(filter).toArray();
    }

    async migrateLocalFiles(localPath) {
        const fs = require('fs');
        const path = require('path');
        const results = { migrated: [], failed: [] };
        const files = fs.readdirSync(localPath);
        for (const file of files) {
            try {
                const buffer = fs.readFileSync(path.join(localPath, file));
                const id = await this.uploadFile(file, buffer, { originalName: file });
                results.migrated.push({ file, id: id.toString() });
            } catch (e) {
                results.failed.push({ file, error: e.message });
            }
        }
        return results;
    }

    async disconnect() {
        if (this.client) await this.client.close();
    }
}

module.exports = GridFSMigration;
