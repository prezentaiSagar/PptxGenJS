/**
 * Unit tests for gen-fonts.ts - Font embedding utilities
 */

import { describe, it, expect } from 'vitest'
import {
	detectFontFormat,
	convertToTrueType,
	obfuscateFont,
	extractFontName,
	base64ToArrayBuffer,
	processFont
} from '../../src/gen-fonts'

describe('gen-fonts', () => {
	describe('detectFontFormat', () => {
		it('should detect TTF format from magic bytes', () => {
			// TTF magic bytes: 0x00 0x01 0x00 0x00
			const ttfData = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0x00, 0x10, 0x00, 0x00])
			expect(detectFontFormat(ttfData.buffer)).toBe('ttf')
		})

		it('should detect OTF format from magic bytes', () => {
			// OTF magic bytes: OTTO (0x4F 0x54 0x54 0x4F)
			const otfData = new Uint8Array([0x4F, 0x54, 0x54, 0x4F, 0x00, 0x10, 0x00, 0x00])
			expect(detectFontFormat(otfData.buffer)).toBe('otf')
		})

		it('should detect WOFF format from magic bytes', () => {
			// WOFF magic bytes: wOFF (0x77 0x4F 0x46 0x46)
			const woffData = new Uint8Array([0x77, 0x4F, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00])
			expect(detectFontFormat(woffData.buffer)).toBe('woff')
		})

		it('should throw error for WOFF2 format (unsupported)', () => {
			// WOFF2 magic bytes: wOF2 (0x77 0x4F 0x46 0x32)
			const woff2Data = new Uint8Array([0x77, 0x4F, 0x46, 0x32, 0x00, 0x00, 0x00, 0x00])
			expect(() => detectFontFormat(woff2Data.buffer)).toThrow('WOFF2 format is not supported')
		})

		it('should throw error for file too small', () => {
			const smallData = new Uint8Array([0x00, 0x01])
			expect(() => detectFontFormat(smallData.buffer)).toThrow('Invalid font file: too small')
		})

		it('should throw error for unknown format', () => {
			const unknownData = new Uint8Array([0xFF, 0xFF, 0xFF, 0xFF, 0x00, 0x00, 0x00, 0x00])
			expect(() => detectFontFormat(unknownData.buffer)).toThrow('Unknown font format')
		})
	})

	describe('convertToTrueType', () => {
		it('should return TTF data unchanged', () => {
			const ttfData = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0x00, 0x10]).buffer
			const result = convertToTrueType(ttfData, 'ttf')
			expect(result).toBe(ttfData)
		})

		it('should return OTF data unchanged', () => {
			const otfData = new Uint8Array([0x4F, 0x54, 0x54, 0x4F, 0x00, 0x10]).buffer
			const result = convertToTrueType(otfData, 'otf')
			expect(result).toBe(otfData)
		})

		it('should throw for unsupported format', () => {
			const data = new Uint8Array([0x00, 0x01, 0x00, 0x00]).buffer
			expect(() => convertToTrueType(data, 'xyz' as any)).toThrow('Unsupported font format')
		})
	})

	describe('obfuscateFont', () => {
		it('should obfuscate font data and return GUID', () => {
			// Create simple test data
			const originalData = new Uint8Array(64)
			for (let i = 0; i < 64; i++) {
				originalData[i] = i
			}

			const { obfuscated, guid } = obfuscateFont(originalData.buffer)

			// Check GUID format (XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX)
			expect(guid).toMatch(/^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i)

			// Check obfuscated data is different from original (first 32 bytes are XORed)
			const obfuscatedArray = new Uint8Array(obfuscated)
			let hasDifference = false
			for (let i = 0; i < 32; i++) {
				if (obfuscatedArray[i] !== originalData[i]) {
					hasDifference = true
					break
				}
			}
			expect(hasDifference).toBe(true)

			// Bytes after 32 should be unchanged
			for (let i = 32; i < 64; i++) {
				expect(obfuscatedArray[i]).toBe(originalData[i])
			}
		})

		it('should produce different GUIDs on each call', () => {
			const data = new Uint8Array(64).buffer
			const result1 = obfuscateFont(data)
			const result2 = obfuscateFont(data)

			expect(result1.guid).not.toBe(result2.guid)
		})

		it('should handle small data (less than 32 bytes)', () => {
			const smallData = new Uint8Array(16).buffer
			const { obfuscated, guid } = obfuscateFont(smallData)

			expect(guid).toBeTruthy()
			expect(obfuscated.byteLength).toBe(16)
		})
	})

	describe('base64ToArrayBuffer', () => {
		it('should convert simple base64 to ArrayBuffer', () => {
			// 'Hello' in base64 is 'SGVsbG8='
			const base64 = 'SGVsbG8='
			const result = base64ToArrayBuffer(base64)
			const uint8 = new Uint8Array(result)

			expect(uint8[0]).toBe(72) // H
			expect(uint8[1]).toBe(101) // e
			expect(uint8[2]).toBe(108) // l
			expect(uint8[3]).toBe(108) // l
			expect(uint8[4]).toBe(111) // o
		})

		it('should handle data URL format', () => {
			// data:application/octet-stream;base64,SGVsbG8=
			const dataUrl = 'data:application/octet-stream;base64,SGVsbG8='
			const result = base64ToArrayBuffer(dataUrl)
			const uint8 = new Uint8Array(result)

			expect(uint8.length).toBe(5)
			expect(uint8[0]).toBe(72) // H
		})

		it('should convert empty base64 to empty ArrayBuffer', () => {
			const result = base64ToArrayBuffer('')
			expect(result.byteLength).toBe(0)
		})
	})

	describe('extractFontName', () => {
		it('should throw error when name table is not found', () => {
			// Minimal TTF-like structure without name table
			const data = new Uint8Array([
				0x00, 0x01, 0x00, 0x00, // TTF signature
				0x00, 0x00, // numTables = 0
				0x00, 0x00, // searchRange
				0x00, 0x00, // entrySelector
				0x00, 0x00 // rangeShift
			])

			expect(() => extractFontName(data.buffer)).toThrow('Font name table not found')
		})

		it('should throw for font without family name records', () => {
			// Create minimal TTF with name table but no family name records
			// This is a simplified structure for testing
			const data = createMinimalTTFWithNameTable([])
			expect(() => extractFontName(data.buffer)).toThrow('Font family name not found')
		})
	})

	describe('processFont', () => {
		it('should process TTF font data', () => {
			// Create minimal valid TTF data with name table
			const ttfData = createMinimalTTFWithFamilyName('TestFont')

			const result = processFont(ttfData.buffer, 'ttf')

			expect(result.data).toBeDefined()
			expect(result.guid).toMatch(/^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i)
			expect(result.detectedName).toBe('TestFont')
		})

		it('should process base64 encoded font data', () => {
			const ttfData = createMinimalTTFWithFamilyName('Base64Font')
			const base64 = Buffer.from(ttfData).toString('base64')

			const result = processFont(base64, 'ttf')

			expect(result.data).toBeDefined()
			expect(result.guid).toBeTruthy()
		})

		it('should auto-detect TTF format when not provided', () => {
			const ttfData = createMinimalTTFWithFamilyName('AutoDetect')

			const result = processFont(ttfData.buffer)

			expect(result.data).toBeDefined()
			expect(result.guid).toBeTruthy()
		})

		it('should handle font name extraction failure gracefully', () => {
			// Create TTF data that will fail name extraction
			const ttfData = new Uint8Array([
				0x00, 0x01, 0x00, 0x00, // TTF signature
				0x00, 0x01, // numTables = 1
				0x00, 0x10, // searchRange
				0x00, 0x00, // entrySelector
				0x00, 0x00, // rangeShift
				// Fake table entry (not 'name')
				0x68, 0x65, 0x61, 0x64, // 'head'
				0x00, 0x00, 0x00, 0x00, // checksum
				0x00, 0x00, 0x00, 0x1C, // offset
				0x00, 0x00, 0x00, 0x10 // length
			])

			// Should not throw, but return 'Unknown' as detectedName
			const result = processFont(ttfData.buffer, 'ttf')
			expect(result.detectedName).toBe('Unknown')
		})
	})
})

/**
 * Helper function to create a minimal TTF structure with name table
 */
function createMinimalTTFWithNameTable (nameRecords: Array<{ platformID: number, encodingID: number, languageID: number, nameID: number, value: string }>): Uint8Array {
	// Calculate sizes
	const nameTableHeaderSize = 6
	const nameRecordSize = 12
	const stringData: number[] = []
	const recordsData: Array<{ offset: number, length: number, data: Uint8Array }> = []

	// Build string data
	let stringOffset = 0
	nameRecords.forEach(record => {
		let bytes: Uint8Array
		if (record.platformID === 3 && record.encodingID === 1) {
			// UTF-16BE
			bytes = new Uint8Array(record.value.length * 2)
			for (let i = 0; i < record.value.length; i++) {
				bytes[i * 2] = (record.value.charCodeAt(i) >> 8) & 0xFF
				bytes[i * 2 + 1] = record.value.charCodeAt(i) & 0xFF
			}
		} else {
			// ASCII
			bytes = new Uint8Array(record.value.length)
			for (let i = 0; i < record.value.length; i++) {
				bytes[i] = record.value.charCodeAt(i)
			}
		}
		recordsData.push({ offset: stringOffset, length: bytes.length, data: bytes })
		stringOffset += bytes.length
		stringData.push(...bytes)
	})

	const nameTableSize = nameTableHeaderSize + nameRecords.length * nameRecordSize + stringData.length
	const tableOffset = 28 // After header (12) + one table entry (16)

	// Build the font
	const totalSize = tableOffset + nameTableSize
	const data = new Uint8Array(totalSize)
	const view = new DataView(data.buffer)

	// TTF Header
	view.setUint32(0, 0x00010000, false) // sfnt version
	view.setUint16(4, 1, false) // numTables
	view.setUint16(6, 16, false) // searchRange
	view.setUint16(8, 0, false) // entrySelector
	view.setUint16(10, 0, false) // rangeShift

	// Table directory entry for 'name'
	data[12] = 0x6E // 'n'
	data[13] = 0x61 // 'a'
	data[14] = 0x6D // 'm'
	data[15] = 0x65 // 'e'
	view.setUint32(16, 0, false) // checksum
	view.setUint32(20, tableOffset, false) // offset
	view.setUint32(24, nameTableSize, false) // length

	// Name table header
	const nameOffset = tableOffset
	view.setUint16(nameOffset, 0, false) // format
	view.setUint16(nameOffset + 2, nameRecords.length, false) // count
	view.setUint16(nameOffset + 4, nameTableHeaderSize + nameRecords.length * nameRecordSize, false) // stringOffset

	// Name records
	nameRecords.forEach((record, idx) => {
		const recOffset = nameOffset + 6 + idx * 12
		view.setUint16(recOffset, record.platformID, false)
		view.setUint16(recOffset + 2, record.encodingID, false)
		view.setUint16(recOffset + 4, record.languageID, false)
		view.setUint16(recOffset + 6, record.nameID, false)
		view.setUint16(recOffset + 8, recordsData[idx].length, false)
		view.setUint16(recOffset + 10, recordsData[idx].offset, false)
	})

	// String data
	const stringsStart = nameOffset + nameTableHeaderSize + nameRecords.length * nameRecordSize
	stringData.forEach((byte, idx) => {
		data[stringsStart + idx] = byte
	})

	return data
}

/**
 * Helper function to create minimal TTF with a font family name
 */
function createMinimalTTFWithFamilyName (familyName: string): Uint8Array {
	return createMinimalTTFWithNameTable([
		{ platformID: 3, encodingID: 1, languageID: 0x0409, nameID: 1, value: familyName }
	])
}



