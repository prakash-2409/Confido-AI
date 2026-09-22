/**
 * Resume Parsing Utility
 * 
 * Handles text extraction from:
 * - PDF files (using pdf-parse v1.x)
 * - DOCX files (using mammoth)
 */

const fs = require('fs');
const path = require('path');

const mammoth = require('mammoth');
const { ApiError } = require('../middlewares/errorHandler');

/**
 * Extract text from a uploaded resume file
 * @param {Object} file - Multer file object
 * @returns {Promise<string>} - Extracted text
 */
const parseResume = async (file) => {
    try {
        console.log('📄 Parsing resume:', file.originalname, 'Type:', file.mimetype);

        const buffer = fs.readFileSync(file.path);
        console.log('📄 File buffer size:', buffer.length, 'bytes');

        if (file.mimetype === 'application/pdf') {
            return await parsePdf(buffer, file.originalname);
        }
        else if (
            file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
            file.mimetype === 'application/msword'
        ) {
            return await parseDocx(buffer);
        }
        else {
            throw new ApiError(400, 'Unsupported file format. Please upload PDF or DOCX.');
        }
    } catch (error) {
        console.error('❌ Resume parsing error:', error);
        if (error instanceof ApiError) throw error;
        throw new ApiError(500, `Failed to parse resume: ${error.message}`);
    }
};

/**
 * Extract text from PDF buffer using pdfjs-dist directly.
 * pdf-parse v1.1.4 bundles pdfjs-dist v1.10.100 which is incompatible with Node.js v24+.
 * Falls back to pdf-parse if pdfjs-dist is not installed separately.
 */
const parsePdf = async (buffer, filename = 'unknown') => {
    try {
        console.log('📄 Attempting PDF parse for:', filename);

        let text;
        try {
            const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
            const uint8 = new Uint8Array(buffer);
            const doc = await pdfjs.getDocument({ data: uint8, useSystemFonts: true }).promise;
            const pages = [];
            for (let i = 1; i <= doc.numPages; i++) {
                const page = await doc.getPage(i);
                const content = await page.getTextContent();
                const pageText = content.items.map(item => item.str).join(' ');
                pages.push(pageText);
            }
            text = pages.join('\n\n');
            console.log('✅ PDF parsed via pdfjs-dist. Pages:', doc.numPages, 'Text length:', text?.length);
        } catch (pdfjsError) {
            console.warn('⚠️ pdfjs-dist unavailable, falling back to pdf-parse:', pdfjsError.message);
            const pdf = require('pdf-parse');
            const data = await pdf(buffer);
            text = data.text;
            console.log('✅ PDF parsed via pdf-parse. Pages:', data.numpages, 'Text length:', text?.length);
        }

        if (!text || text.trim().length === 0) {
            throw new Error('PDF appears to be empty or image-based (no extractable text)');
        }

        return cleanText(text);
    } catch (error) {
        console.error('❌ PDF parse error details:', error.message);
        throw new Error(`Could not parse PDF file: ${error.message}`);
    }
};

/**
 * Extract text from DOCX buffer
 * @param {Buffer} buffer 
 * @returns {Promise<string>}
 */
const parseDocx = async (buffer) => {
    try {
        const result = await mammoth.extractRawText({ buffer });
        return cleanText(result.value);
    } catch (error) {
        console.error('DOCX parse error:', error); // Log actual error for debugging
        throw new Error('Could not parse DOCX file');
    }
};

/**
 * Clean extracted text options
 * - Remove excessive whitespace
 * - Normalize newlines
 * - Remove null characters
 * @param {string} text 
 * @returns {string}
 */
const cleanText = (text) => {
    if (!text) return '';

    return text
        .replace(/\0/g, '') // Remove null bytes
        .replace(/(\r\n|\n|\r)/gm, '\n') // Normalize newlines
        .replace(/\s+/g, ' ') // Replace multiple spaces with single space
        .trim();
};

module.exports = {
    parseResume,
};
