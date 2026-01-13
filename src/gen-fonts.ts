/**
 * PptxGenJS: Font Embedding Utilities
 * Handles font format detection, conversion, and ODTTF obfuscation for embedding fonts in PPTX files.
 */

import { FontFormat } from './core-interfaces'

// Magic bytes for font format detection
const MAGIC_BYTES = {
	TTF: [0x00, 0x01, 0x00, 0x00], // TrueType
	OTF: [0x4F, 0x54, 0x54, 0x4F], // OpenType (OTTO)
	WOFF: [0x77, 0x4F, 0x46, 0x46], // wOFF
	WOFF2: [0x77, 0x4F, 0x46, 0x32], // wOF2
	EOT: null // EOT detection is more complex, uses different approach
} as const

/**
 * Detect font format from file data using magic bytes
 * @param data - Font file data as ArrayBuffer
 * @returns Detected font format
 * @throws Error if format cannot be detected
 */
export function detectFontFormat (data: ArrayBuffer): FontFormat {
	const view = new Uint8Array(data)

	if (view.length < 4) {
		throw new Error('Invalid font file: too small')
	}

	// Check for TrueType
	if (matchMagicBytes(view, MAGIC_BYTES.TTF)) {
		return 'ttf'
	}

	// Check for OpenType (OTF)
	if (matchMagicBytes(view, MAGIC_BYTES.OTF)) {
		return 'otf'
	}

	// Check for WOFF
	if (matchMagicBytes(view, MAGIC_BYTES.WOFF)) {
		return 'woff'
	}

	// Check for WOFF2 (not fully supported but detected)
	if (matchMagicBytes(view, MAGIC_BYTES.WOFF2)) {
		throw new Error('WOFF2 format is not supported. Please convert to WOFF, TTF, or OTF.')
	}

	// Check for EOT - has signature at specific offset
	if (isEotFormat(view)) {
		return 'eot'
	}

	throw new Error('Unknown font format. Supported formats: TTF, OTF, WOFF, EOT')
}

/**
 * Check if bytes match magic bytes pattern
 */
function matchMagicBytes (data: Uint8Array, magic: readonly number[]): boolean {
	for (let i = 0; i < magic.length; i++) {
		if (data[i] !== magic[i]) {
			return false
		}
	}
	return true
}

/**
 * Check if data is EOT format
 * EOT has a specific structure with magic number at offset 34-37
 */
function isEotFormat (data: Uint8Array): boolean {
	if (data.length < 40) return false

	// EOT magic signature: 0x504C (LP) at position 34-35
	// Also check EOT version marker
	const eotSize = data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24)

	// Simple heuristic: EOT files start with their size as first 4 bytes (little-endian)
	// and the size should be close to the actual data length
	return eotSize > 0 && eotSize <= data.length + 100 && data[34] === 0x4C && data[35] === 0x50
}

/**
 * Convert font data to raw TrueType/OpenType format
 * @param data - Font file data
 * @param format - Source format
 * @returns Raw TrueType/OpenType data
 */
export function convertToTrueType (data: ArrayBuffer, format: FontFormat): ArrayBuffer {
	switch (format) {
		case 'ttf':
		case 'otf':
			// Already in correct format
			return data

		case 'woff':
			return decompressWoff(data)

		case 'eot':
			return extractEotFont(data)

		default:
			throw new Error(`Unsupported font format: ${format}`)
	}
}

/**
 * Decompress WOFF to raw TrueType/OpenType
 * WOFF is a compressed wrapper around TTF/OTF
 */
function decompressWoff (data: ArrayBuffer): ArrayBuffer {
	const view = new DataView(data)
	const uint8 = new Uint8Array(data)

	// WOFF Header
	// const signature = view.getUint32(0, false) // 'wOFF'
	// const flavor = view.getUint32(4, false) // TTF or OTF
	const length = view.getUint32(8, false) // Total WOFF file size
	const numTables = view.getUint16(12, false)
	// const reserved = view.getUint16(14, false)
	const totalSfntSize = view.getUint32(16, false) // Uncompressed font size
	// const majorVersion = view.getUint16(20, false)
	// const minorVersion = view.getUint16(22, false)
	// const metaOffset = view.getUint32(24, false)
	// const metaLength = view.getUint32(28, false)
	// const metaOrigLength = view.getUint32(32, false)
	// const privOffset = view.getUint32(36, false)
	// const privLength = view.getUint32(40, false)

	if (length !== data.byteLength) {
		throw new Error('Invalid WOFF file: size mismatch')
	}

	// Output buffer for uncompressed font
	const output = new Uint8Array(totalSfntSize)
	const outView = new DataView(output.buffer)

	// Read table directory entries (starts at offset 44)
	interface WoffTableEntry {
		tag: number
		offset: number
		compLength: number
		origLength: number
		origChecksum: number
	}

	const tables: WoffTableEntry[] = []
	let tableOffset = 44

	for (let i = 0; i < numTables; i++) {
		tables.push({
			tag: view.getUint32(tableOffset, false),
			offset: view.getUint32(tableOffset + 4, false),
			compLength: view.getUint32(tableOffset + 8, false),
			origLength: view.getUint32(tableOffset + 12, false),
			origChecksum: view.getUint32(tableOffset + 16, false)
		})
		tableOffset += 20
	}

	// Write sfnt header
	const searchRange = Math.pow(2, Math.floor(Math.log2(numTables))) * 16
	const entrySelector = Math.floor(Math.log2(numTables))
	const rangeShift = numTables * 16 - searchRange

	// Get flavor from original WOFF header
	const flavor = view.getUint32(4, false)
	outView.setUint32(0, flavor, false) // sfnt version (flavor)
	outView.setUint16(4, numTables, false)
	outView.setUint16(6, searchRange, false)
	outView.setUint16(8, entrySelector, false)
	outView.setUint16(10, rangeShift, false)

	// Calculate where table data starts (after sfnt header and directory)
	let dataOffset = 12 + numTables * 16

	// Align to 4-byte boundary
	dataOffset = (dataOffset + 3) & ~3

	// Write table directory and decompress table data
	let dirOffset = 12
	for (const table of tables) {
		// Write table directory entry
		outView.setUint32(dirOffset, table.tag, false) // tag
		outView.setUint32(dirOffset + 4, table.origChecksum, false) // checksum
		outView.setUint32(dirOffset + 8, dataOffset, false) // offset
		outView.setUint32(dirOffset + 12, table.origLength, false) // length
		dirOffset += 16

		// Copy/decompress table data
		const compData = uint8.slice(table.offset, table.offset + table.compLength)

		if (table.compLength === table.origLength) {
			// Not compressed, copy directly
			output.set(compData, dataOffset)
		} else {
			// Compressed with zlib/deflate - decompress
			const decompressed = inflateRaw(compData)
			if (decompressed.length !== table.origLength) {
				throw new Error(`WOFF decompression error: expected ${table.origLength} bytes, got ${decompressed.length}`)
			}
			output.set(decompressed, dataOffset)
		}

		// Move to next table (4-byte aligned)
		dataOffset += table.origLength
		dataOffset = (dataOffset + 3) & ~3
	}

	return output.buffer
}

/**
 * Simple DEFLATE/raw inflate implementation
 * Decompresses zlib-compressed data (raw deflate, no header)
 */
function inflateRaw (data: Uint8Array): Uint8Array {
	// Simple inflate implementation for WOFF decompression
	// WOFF uses raw DEFLATE (RFC 1951), not zlib wrapper

	const output: number[] = []
	let pos = 0

	// Fixed Huffman code lengths
	const fixedLitLenLengths = new Uint8Array(288)
	for (let i = 0; i <= 143; i++) fixedLitLenLengths[i] = 8
	for (let i = 144; i <= 255; i++) fixedLitLenLengths[i] = 9
	for (let i = 256; i <= 279; i++) fixedLitLenLengths[i] = 7
	for (let i = 280; i <= 287; i++) fixedLitLenLengths[i] = 8

	const fixedDistLengths = new Uint8Array(32)
	for (let i = 0; i < 32; i++) fixedDistLengths[i] = 5

	let bitBuf = 0
	let bitCount = 0

	function readBits (n: number): number {
		while (bitCount < n) {
			if (pos >= data.length) throw new Error('Unexpected end of data')
			bitBuf |= data[pos++] << bitCount
			bitCount += 8
		}
		const result = bitBuf & ((1 << n) - 1)
		bitBuf >>= n
		bitCount -= n
		return result
	}

	function buildHuffmanTable (lengths: Uint8Array): { codes: Uint16Array, bits: Uint8Array } {
		const maxBits = Math.max(...lengths)
		const codes = new Uint16Array(lengths.length)
		const bits = new Uint8Array(lengths.length)

		const blCount = new Uint16Array(maxBits + 1)
		for (const len of lengths) {
			if (len > 0) blCount[len]++
		}

		const nextCode = new Uint16Array(maxBits + 1)
		let code = 0
		for (let bit = 1; bit <= maxBits; bit++) {
			code = (code + blCount[bit - 1]) << 1
			nextCode[bit] = code
		}

		for (let i = 0; i < lengths.length; i++) {
			const len = lengths[i]
			if (len > 0) {
				codes[i] = nextCode[len]++
				bits[i] = len
			}
		}

		return { codes, bits }
	}

	function decodeSymbol (table: { codes: Uint16Array, bits: Uint8Array }): number {
		let code = 0
		let bitLen = 0

		for (let i = 1; i <= 15; i++) {
			code = (code << 1) | readBits(1)
			bitLen++

			for (let j = 0; j < table.codes.length; j++) {
				if (table.bits[j] === bitLen && table.codes[j] === code) {
					return j
				}
			}
		}
		throw new Error('Invalid Huffman code')
	}

	// Length base values for codes 257-285
	const lenBase = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
	const lenExtra = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]

	// Distance base values
	const distBase = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
	const distExtra = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]

	let bfinal = 0
	while (bfinal === 0) {
		bfinal = readBits(1)
		const btype = readBits(2)

		if (btype === 0) {
			// No compression
			bitBuf = 0
			bitCount = 0
			const len = data[pos] | (data[pos + 1] << 8)
			pos += 4 // skip len and nlen
			for (let i = 0; i < len; i++) {
				output.push(data[pos++])
			}
		} else if (btype === 1 || btype === 2) {
			// Compressed with Huffman codes
			let litLenTable: { codes: Uint16Array, bits: Uint8Array }
			let distTable: { codes: Uint16Array, bits: Uint8Array }

			if (btype === 1) {
				// Fixed Huffman codes
				litLenTable = buildHuffmanTable(fixedLitLenLengths)
				distTable = buildHuffmanTable(fixedDistLengths)
			} else {
				// Dynamic Huffman codes
				const hlit = readBits(5) + 257
				const hdist = readBits(5) + 1
				const hclen = readBits(4) + 4

				const codeLenOrder = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
				const codeLengths = new Uint8Array(19)
				for (let i = 0; i < hclen; i++) {
					codeLengths[codeLenOrder[i]] = readBits(3)
				}
				const codeLenTable = buildHuffmanTable(codeLengths)

				const allLengths = new Uint8Array(hlit + hdist)
				let idx = 0
				while (idx < allLengths.length) {
					const sym = decodeSymbol(codeLenTable)
					if (sym < 16) {
						allLengths[idx++] = sym
					} else if (sym === 16) {
						const repeat = readBits(2) + 3
						const prev = allLengths[idx - 1]
						for (let i = 0; i < repeat; i++) allLengths[idx++] = prev
					} else if (sym === 17) {
						const repeat = readBits(3) + 3
						for (let i = 0; i < repeat; i++) allLengths[idx++] = 0
					} else {
						const repeat = readBits(7) + 11
						for (let i = 0; i < repeat; i++) allLengths[idx++] = 0
					}
				}

				litLenTable = buildHuffmanTable(allLengths.slice(0, hlit))
				distTable = buildHuffmanTable(allLengths.slice(hlit))
			}

			// Decode data
			while (true) {
				const sym = decodeSymbol(litLenTable)
				if (sym < 256) {
					output.push(sym)
				} else if (sym === 256) {
					break
				} else {
					const lenIdx = sym - 257
					const length = lenBase[lenIdx] + readBits(lenExtra[lenIdx])

					const distSym = decodeSymbol(distTable)
					const distance = distBase[distSym] + readBits(distExtra[distSym])

					for (let i = 0; i < length; i++) {
						output.push(output[output.length - distance])
					}
				}
			}
		} else {
			throw new Error('Invalid block type')
		}
	}

	return new Uint8Array(output)
}

/**
 * Extract raw font data from EOT container
 * EOT is a Microsoft format that wraps TTF with additional metadata
 */
function extractEotFont (data: ArrayBuffer): ArrayBuffer {
	const view = new DataView(data)
	const uint8 = new Uint8Array(data)

	// EOT header structure (simplified)
	// const eotSize = view.getUint32(0, true)
	const fontDataSize = view.getUint32(4, true)
	// const version = view.getUint32(8, true)
	// const flags = view.getUint32(12, true)
	const panose = new Uint8Array(10)
	for (let i = 0; i < 10; i++) panose[i] = uint8[16 + i]

	// const charset = uint8[26]
	// const italic = uint8[27]
	// const weight = view.getUint32(28, true)
	// const fsType = view.getUint16(32, true)
	const magicNumber = view.getUint16(34, true)

	if (magicNumber !== 0x504C) { // 'LP'
		throw new Error('Invalid EOT file: magic number mismatch')
	}

	// Skip variable-length fields to find font data
	// Family name, style name, version name, full name are null-terminated UTF-16 strings
	let offset = 82 // Start of variable fields

	// Skip family name
	const familyNameSize = view.getUint16(80, true)
	offset += familyNameSize

	// Skip style name
	const styleNameSize = view.getUint16(offset, true)
	offset += 2 + styleNameSize

	// Skip version name
	const versionNameSize = view.getUint16(offset, true)
	offset += 2 + versionNameSize

	// Skip full name
	const fullNameSize = view.getUint16(offset, true)
	offset += 2 + fullNameSize

	// Root string (optional, check if present)
	if (offset + 2 <= data.byteLength) {
		const rootStringSize = view.getUint16(offset, true)
		offset += 2 + rootStringSize
	}

	// Font data starts here
	const fontData = uint8.slice(offset, offset + fontDataSize)

	// Check if font data is compressed (MTX compression)
	// For simplicity, assume uncompressed - most modern EOT files are not compressed
	if (fontData[0] === 0x00 && fontData[1] === 0x01 && fontData[2] === 0x00 && fontData[3] === 0x00) {
		// Already TTF format
		return fontData.buffer.slice(fontData.byteOffset, fontData.byteOffset + fontData.byteLength)
	}

	// If compressed, would need MTX decompression (complex, rarely used)
	// For now, return as-is and let it fail gracefully if compressed
	return fontData.buffer.slice(fontData.byteOffset, fontData.byteOffset + fontData.byteLength)
}

/**
 * Obfuscate font data using ODTTF format (OOXML specification)
 * XORs the first 32 bytes with the GUID
 * @param data - Raw TrueType/OpenType font data
 * @returns Obfuscated data and the GUID used
 */
export function obfuscateFont (data: ArrayBuffer): { obfuscated: ArrayBuffer, guid: string } {
	// Generate a random GUID
	const guid = generateGuid()

	// Convert GUID to byte array for XOR (reverse byte order as per OOXML spec)
	const guidBytes = guidToBytes(guid)

	// Copy data and XOR first 32 bytes
	const result = new Uint8Array(data.byteLength)
	const source = new Uint8Array(data)
	result.set(source)

	// XOR first 32 bytes with GUID bytes (repeated twice)
	for (let i = 0; i < 32; i++) {
		result[i] ^= guidBytes[i % 16]
	}

	return {
		obfuscated: result.buffer,
		guid
	}
}

/**
 * Generate a random GUID in standard format
 * Format: XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
 */
function generateGuid (): string {
	const hex = '0123456789ABCDEF'
	let guid = ''

	for (let i = 0; i < 36; i++) {
		if (i === 8 || i === 13 || i === 18 || i === 23) {
			guid += '-'
		} else if (i === 14) {
			guid += '4' // Version 4
		} else if (i === 19) {
			guid += hex[(Math.random() * 4) | 8] // Variant
		} else {
			guid += hex[(Math.random() * 16) | 0]
		}
	}

	return guid
}

/**
 * Convert GUID string to byte array for obfuscation
 * OOXML spec requires specific byte order
 */
function guidToBytes (guid: string): Uint8Array {
	const bytes = new Uint8Array(16)
	const parts = guid.replace(/-/g, '')

	// GUID byte order for ODTTF: first 4 bytes reversed, next 2 reversed, next 2 reversed, rest in order
	// Format: AABBCCDD-EEFF-GGHH-IIJJ-KKLLMMNNOOPP
	// Bytes:  DD CC BB AA FF EE HH GG II JJ KK LL MM NN OO PP

	// First 4 bytes (reversed)
	bytes[0] = parseInt(parts.substring(6, 8), 16)
	bytes[1] = parseInt(parts.substring(4, 6), 16)
	bytes[2] = parseInt(parts.substring(2, 4), 16)
	bytes[3] = parseInt(parts.substring(0, 2), 16)

	// Next 2 bytes (reversed)
	bytes[4] = parseInt(parts.substring(10, 12), 16)
	bytes[5] = parseInt(parts.substring(8, 10), 16)

	// Next 2 bytes (reversed)
	bytes[6] = parseInt(parts.substring(14, 16), 16)
	bytes[7] = parseInt(parts.substring(12, 14), 16)

	// Remaining 8 bytes (in order)
	for (let i = 0; i < 8; i++) {
		bytes[8 + i] = parseInt(parts.substring(16 + i * 2, 18 + i * 2), 16)
	}

	return bytes
}

/**
 * Extract font family name from TrueType/OpenType font data
 * Parses the 'name' table to get the font family name
 * @param data - TrueType/OpenType font data
 * @returns Font family name
 */
export function extractFontName (data: ArrayBuffer): string {
	const view = new DataView(data)
	const uint8 = new Uint8Array(data)

	// Read number of tables
	const numTables = view.getUint16(4, false)

	// Find 'name' table
	let nameTableOffset = 0
	for (let i = 0; i < numTables; i++) {
		const tableOffset = 12 + i * 16
		const tag = String.fromCharCode(
			uint8[tableOffset],
			uint8[tableOffset + 1],
			uint8[tableOffset + 2],
			uint8[tableOffset + 3]
		)
		if (tag === 'name') {
			nameTableOffset = view.getUint32(tableOffset + 8, false)
			break
		}
	}

	if (nameTableOffset === 0) {
		throw new Error('Font name table not found')
	}

	// Parse name table
	// const format = view.getUint16(nameTableOffset, false)
	const count = view.getUint16(nameTableOffset + 2, false)
	const stringOffset = view.getUint16(nameTableOffset + 4, false)

	// Look for name ID 1 (Font Family) or 4 (Full Name)
	for (let i = 0; i < count; i++) {
		const recordOffset = nameTableOffset + 6 + i * 12
		const platformID = view.getUint16(recordOffset, false)
		const encodingID = view.getUint16(recordOffset + 2, false)
		// const languageID = view.getUint16(recordOffset + 4, false)
		const nameID = view.getUint16(recordOffset + 6, false)
		const length = view.getUint16(recordOffset + 8, false)
		const offset = view.getUint16(recordOffset + 10, false)

		// Name ID 1 = Font Family, prioritize Windows Unicode (platformID 3, encodingID 1)
		if (nameID === 1) {
			const strStart = nameTableOffset + stringOffset + offset
			const strData = uint8.slice(strStart, strStart + length)

			if (platformID === 3 && encodingID === 1) {
				// Windows Unicode (UTF-16BE)
				return decodeUtf16Be(strData)
			} else if (platformID === 1 && encodingID === 0) {
				// Mac Roman
				return String.fromCharCode(...strData)
			}
		}
	}

	// Fallback: try to find any family name
	for (let i = 0; i < count; i++) {
		const recordOffset = nameTableOffset + 6 + i * 12
		const nameID = view.getUint16(recordOffset + 6, false)
		const length = view.getUint16(recordOffset + 8, false)
		const offset = view.getUint16(recordOffset + 10, false)

		if (nameID === 1 && length > 0) {
			const strStart = nameTableOffset + stringOffset + offset
			const strData = uint8.slice(strStart, strStart + length)
			// Try UTF-16BE first, fall back to ASCII
			try {
				const name = decodeUtf16Be(strData)
				if (name.length > 0) return name
			} catch {
				return String.fromCharCode(...strData)
			}
		}
	}

	throw new Error('Font family name not found')
}

/**
 * Decode UTF-16 Big Endian string
 */
function decodeUtf16Be (data: Uint8Array): string {
	let result = ''
	for (let i = 0; i < data.length; i += 2) {
		const charCode = (data[i] << 8) | data[i + 1]
		if (charCode > 0) {
			result += String.fromCharCode(charCode)
		}
	}
	return result
}

/**
 * Convert base64 string to ArrayBuffer
 * @param base64 - Base64 encoded string
 * @returns ArrayBuffer
 */
export function base64ToArrayBuffer (base64: string): ArrayBuffer {
	// Handle data URL format
	const base64Data = base64.includes(',') ? base64.split(',')[1] : base64

	// Node.js environment
	if (typeof Buffer !== 'undefined') {
		const buffer = Buffer.from(base64Data, 'base64')
		return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
	}

	// Browser environment
	const binaryString = atob(base64Data)
	const bytes = new Uint8Array(binaryString.length)
	for (let i = 0; i < binaryString.length; i++) {
		bytes[i] = binaryString.charCodeAt(i)
	}
	return bytes.buffer
}

/**
 * Process font for embedding: detect format, convert, and obfuscate
 * @param data - Font data (ArrayBuffer or base64 string)
 * @param format - Optional format hint
 * @returns Processed font data ready for embedding
 */
export function processFont (
	data: ArrayBuffer | string,
	format?: FontFormat
): { data: ArrayBuffer, guid: string, detectedName: string } {
	// Convert base64 to ArrayBuffer if needed
	const arrayBuffer = typeof data === 'string' ? base64ToArrayBuffer(data) : data

	// Detect format if not provided
	const detectedFormat = format ?? detectFontFormat(arrayBuffer)

	// Convert to TrueType/OpenType
	const ttfData = convertToTrueType(arrayBuffer, detectedFormat)

	// Extract font name for validation/reference
	let detectedName = 'Unknown'
	try {
		detectedName = extractFontName(ttfData)
	} catch {
		// Name extraction failed, use default
	}

	// Obfuscate for ODTTF
	const { obfuscated, guid } = obfuscateFont(ttfData)

	return {
		data: obfuscated,
		guid,
		detectedName
	}
}



