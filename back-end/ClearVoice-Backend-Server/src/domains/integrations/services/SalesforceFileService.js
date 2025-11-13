import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import SalesforceApiService from './SalesforceApiService.js';

/**
 * SalesforceFileService
 * 
 * Handles file uploads to Salesforce using ContentVersion and ContentDocumentLink APIs.
 * Used to attach call recordings to Salesforce records (Lead, Opportunity, etc.)
 */
class SalesforceFileService {
    /**
     * Upload a file to Salesforce and attach it to a record
     * 
     * @param {string} organizationId - Organization ID for Salesforce credentials
     * @param {string} recordId - Salesforce record ID to attach file to (e.g., Lead ID, Opportunity ID)
     * @param {string} objectType - Type of Salesforce object (e.g., 'Lead', 'Opportunity')
     * @param {Buffer} fileBuffer - File data as Buffer
     * @param {string} fileName - Name for the file (e.g., 'call-recording-2025-11-13.mp3')
     * @param {string} mimeType - MIME type of file (e.g., 'audio/mpeg')
     * @returns {Promise<{success: boolean, contentDocumentId?: string, contentVersionId?: string, error?: string}>}
     */
    async uploadFileToRecord(organizationId, recordId, objectType, fileBuffer, fileName, mimeType = 'audio/mpeg') {
        try {
            logInfo('SalesforceFileService', 'Starting file upload', {
                organizationId,
                recordId,
                objectType,
                fileName,
                fileSize: fileBuffer.length
            });

            // Step 1: Create ContentVersion (this creates the file in Salesforce)
            const contentVersionResult = await this.createContentVersion(
                organizationId,
                fileBuffer,
                fileName,
                mimeType
            );

            if (!contentVersionResult.success) {
                throw new Error(`Failed to create ContentVersion: ${contentVersionResult.error}`);
            }

            const contentVersionId = contentVersionResult.contentVersionId;
            const contentDocumentId = contentVersionResult.contentDocumentId;

            logInfo('SalesforceFileService', 'ContentVersion created successfully', {
                organizationId,
                contentVersionId,
                contentDocumentId
            });

            // Step 2: Link the file to the record using ContentDocumentLink
            const linkResult = await this.linkFileToRecord(
                organizationId,
                contentDocumentId,
                recordId
            );

            if (!linkResult.success) {
                // File was uploaded but linking failed - log for cleanup
                logError('SalesforceFileService', 'File uploaded but linking failed', {
                    organizationId,
                    contentDocumentId,
                    recordId,
                    error: linkResult.error
                });
                throw new Error(`Failed to link file to record: ${linkResult.error}`);
            }

            logInfo('SalesforceFileService', 'File successfully uploaded and linked', {
                organizationId,
                recordId,
                objectType,
                contentDocumentId,
                fileName
            });

            return {
                success: true,
                contentDocumentId,
                contentVersionId
            };

        } catch (error) {
            logError('SalesforceFileService', 'Failed to upload file to record', {
                organizationId,
                recordId,
                objectType,
                fileName,
                error: error.message
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Create a ContentVersion in Salesforce (uploads the file)
     * 
     * @param {string} organizationId
     * @param {Buffer} fileBuffer
     * @param {string} fileName
     * @param {string} mimeType
     * @returns {Promise<{success: boolean, contentVersionId?: string, contentDocumentId?: string, error?: string}>}
     */
    async createContentVersion(organizationId, fileBuffer, fileName, mimeType) {
        try {
            logDebug('SalesforceFileService', 'Creating ContentVersion', {
                organizationId,
                fileName,
                fileSize: fileBuffer.length
            });

            // Convert Buffer to base64 string for Salesforce
            const base64Data = fileBuffer.toString('base64');

            // ContentVersion payload
            const payload = {
                Title: fileName.replace(/\.[^/.]+$/, ""), // Remove file extension for title
                PathOnClient: fileName,
                VersionData: base64Data,
                ContentLocation: 'S', // S = Stored in Salesforce
                IsMajorVersion: true
            };

            // Create ContentVersion using SalesforceApiService
            const result = await SalesforceApiService.makeRequest(
                organizationId,
                '/sobjects/ContentVersion',
                {
                    method: 'POST',
                    body: JSON.stringify(payload)
                }
            );

            if (!result.success) {
                throw new Error(result.error);
            }

            const contentVersionId = result.data.id;

            // Query to get the ContentDocumentId (we need this for linking)
            const queryResult = await SalesforceApiService.query(
                organizationId,
                `SELECT ContentDocumentId FROM ContentVersion WHERE Id = '${contentVersionId}'`
            );

            if (!queryResult.success || queryResult.records.length === 0) {
                throw new Error('Failed to retrieve ContentDocumentId');
            }

            const contentDocumentId = queryResult.records[0].ContentDocumentId;

            logDebug('SalesforceFileService', 'ContentVersion created', {
                organizationId,
                contentVersionId,
                contentDocumentId
            });

            return {
                success: true,
                contentVersionId,
                contentDocumentId
            };

        } catch (error) {
            logError('SalesforceFileService', 'Failed to create ContentVersion', {
                organizationId,
                fileName,
                error: error.message
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Link a file (ContentDocument) to a Salesforce record
     * 
     * @param {string} organizationId
     * @param {string} contentDocumentId
     * @param {string} recordId - ID of the record to link to
     * @returns {Promise<{success: boolean, contentDocumentLinkId?: string, error?: string}>}
     */
    async linkFileToRecord(organizationId, contentDocumentId, recordId) {
        try {
            logDebug('SalesforceFileService', 'Linking file to record', {
                organizationId,
                contentDocumentId,
                recordId
            });

            // ContentDocumentLink payload
            const payload = {
                ContentDocumentId: contentDocumentId,
                LinkedEntityId: recordId,
                ShareType: 'V', // V = Viewer permission
                Visibility: 'AllUsers' // Visible to all users with access to the record
            };

            const result = await SalesforceApiService.makeRequest(
                organizationId,
                '/sobjects/ContentDocumentLink',
                {
                    method: 'POST',
                    body: JSON.stringify(payload)
                }
            );

            if (!result.success) {
                throw new Error(result.error);
            }

            logDebug('SalesforceFileService', 'File linked to record successfully', {
                organizationId,
                contentDocumentLinkId: result.data.id,
                recordId
            });

            return {
                success: true,
                contentDocumentLinkId: result.data.id
            };

        } catch (error) {
            logError('SalesforceFileService', 'Failed to link file to record', {
                organizationId,
                contentDocumentId,
                recordId,
                error: error.message
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Check if a file is already attached to a record
     * Useful to prevent duplicate uploads
     * 
     * @param {string} organizationId
     * @param {string} recordId
     * @param {string} fileName
     * @returns {Promise<{exists: boolean, contentDocumentId?: string}>}
     */
    async checkFileExists(organizationId, recordId, fileName) {
        try {
            // Query for ContentDocumentLinks related to this record
            const query = `
                SELECT ContentDocument.Id, ContentDocument.Title 
                FROM ContentDocumentLink 
                WHERE LinkedEntityId = '${recordId}' 
                AND ContentDocument.Title = '${fileName.replace(/\.[^/.]+$/, "")}'
                LIMIT 1
            `;

            const result = await SalesforceApiService.query(organizationId, query);

            if (result.success && result.records && result.records.length > 0) {
                return {
                    exists: true,
                    contentDocumentId: result.records[0].ContentDocument.Id
                };
            }

            return { exists: false };

        } catch (error) {
            logError('SalesforceFileService', 'Error checking if file exists', {
                organizationId,
                recordId,
                fileName,
                error: error.message
            });
            return { exists: false };
        }
    }
}

export default new SalesforceFileService();
