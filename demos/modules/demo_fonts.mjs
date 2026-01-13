/**
 * NAME: demo_fonts.mjs
 * AUTH: PptxGenJS Contributors
 * DESC: Demo slides for font embedding feature
 * DEPS: Used by various demos (./demos/browser, ./demos/node, etc.)
 * VER.: 4.0.0
 * BLD.: 20260103
 */

export function genSlides_Fonts(pptx) {
	pptx.addSection({ title: "Font Embedding" });

	genSlide01(pptx);
	genSlide02(pptx);
	genSlide03(pptx);
}

/**
 * SLIDE 1: Font Embedding Overview
 * @param {PptxGenJS} pptx
 */
function genSlide01(pptx) {
	const slide = pptx.addSlide({ sectionTitle: "Font Embedding" });
	slide.addNotes(
		"This slide demonstrates the font embedding feature.\n" +
		"Use pptx.addFont({ fontFace, data, style, format }) to embed fonts.\n" +
		"Supported formats: TTF, OTF, WOFF, EOT\n" +
		"API Docs: https://gitbrent.github.io/PptxGenJS/docs/usage-pres-options.html"
	);

	// Title
	slide.addText("Font Embedding Feature", {
		x: 0.5,
		y: 0.3,
		w: "90%",
		h: 0.6,
		fontSize: 28,
		bold: true,
		color: "363636",
	});

	// Feature overview
	slide.addText(
		"Embed custom fonts to ensure presentations display correctly on any device",
		{
			x: 0.5,
			y: 0.9,
			w: "90%",
			h: 0.4,
			fontSize: 14,
			color: "666666",
		}
	);

	// Feature highlights box
	slide.addShape(pptx.ShapeType.rect, {
		x: 0.5,
		y: 1.5,
		w: 4.5,
		h: 2.8,
		fill: { color: "F5F5F5" },
		line: { color: "CCCCCC", width: 1 },
	});

	slide.addText("Key Features:", {
		x: 0.7,
		y: 1.6,
		w: 4,
		fontSize: 16,
		bold: true,
		color: "333333",
	});

	const features = [
		"• TTF, OTF, WOFF, EOT format support",
		"• Multiple styles per font family",
		"• Auto format detection",
		"• ODTTF obfuscation (OOXML compliant)",
		"• Works in browser and Node.js",
	];

	features.forEach((feature, idx) => {
		slide.addText(feature, {
			x: 0.7,
			y: 2.0 + idx * 0.4,
			w: 4,
			fontSize: 12,
			color: "555555",
		});
	});

	// Code example box
	slide.addShape(pptx.ShapeType.rect, {
		x: 5.2,
		y: 1.5,
		w: 4.3,
		h: 2.8,
		fill: { color: "1E1E1E" },
		line: { color: "333333", width: 1 },
	});

	slide.addText("Usage Example:", {
		x: 5.4,
		y: 1.6,
		w: 4,
		fontSize: 14,
		bold: true,
		color: "FFFFFF",
	});

	const codeLines = [
		"// Load font file",
		"const fontData = await fetch",
		"  ('font.ttf').then(r=>r.arrayBuffer());",
		"",
		"// Embed in presentation",
		"pptx.addFont({",
		"  fontFace: 'MyFont',",
		"  data: fontData,",
		"  style: 'regular'",
		"});",
	];

	codeLines.forEach((line, idx) => {
		const isComment = line.startsWith("//");
		slide.addText(line, {
			x: 5.4,
			y: 1.95 + idx * 0.23,
			w: 4,
			fontSize: 9,
			fontFace: "Courier New",
			color: isComment ? "6A9955" : "D4D4D4",
		});
	});
}

/**
 * SLIDE 2: Font Styles Demo
 * @param {PptxGenJS} pptx
 */
function genSlide02(pptx) {
	const slide = pptx.addSlide({ sectionTitle: "Font Embedding" });
	slide.addNotes(
		"This slide shows different font styles that can be embedded.\n" +
		"Each style (regular, bold, italic, boldItalic) can be a separate font file."
	);

	// Title
	slide.addText("Font Style Variants", {
		x: 0.5,
		y: 0.3,
		w: "90%",
		h: 0.5,
		fontSize: 24,
		bold: true,
		color: "363636",
	});

	// Style descriptions
	const styles = [
		{
			name: "regular",
			desc: "Default text style",
			example: "The quick brown fox jumps over the lazy dog.",
			bold: false,
			italic: false,
		},
		{
			name: "bold",
			desc: "For headings and emphasis",
			example: "The quick brown fox jumps over the lazy dog.",
			bold: true,
			italic: false,
		},
		{
			name: "italic",
			desc: "For quotes and special text",
			example: "The quick brown fox jumps over the lazy dog.",
			bold: false,
			italic: true,
		},
		{
			name: "boldItalic",
			desc: "Combined bold and italic",
			example: "The quick brown fox jumps over the lazy dog.",
			bold: true,
			italic: true,
		},
	];

	styles.forEach((style, idx) => {
		const yPos = 1.0 + idx * 1.0;

		// Style name badge
		slide.addShape(pptx.ShapeType.roundRect, {
			x: 0.5,
			y: yPos,
			w: 1.5,
			h: 0.35,
			fill: { color: "4472C4" },
			line: { color: "2F5496", width: 1 },
		});

		slide.addText(style.name, {
			x: 0.5,
			y: yPos,
			w: 1.5,
			h: 0.35,
			fontSize: 11,
			bold: true,
			color: "FFFFFF",
			align: "center",
			valign: "middle",
		});

		// Description
		slide.addText(style.desc, {
			x: 2.2,
			y: yPos,
			w: 2.5,
			h: 0.35,
			fontSize: 11,
			color: "666666",
			valign: "middle",
		});

		// Example text
		slide.addText(style.example, {
			x: 0.5,
			y: yPos + 0.4,
			w: 9,
			h: 0.4,
			fontSize: 14,
			bold: style.bold,
			italic: style.italic,
			color: "333333",
		});
	});

	// Note at bottom
	slide.addText(
		"Note: Each font style requires a separate addFont() call with the corresponding font file.",
		{
			x: 0.5,
			y: 5.0,
			w: "90%",
			h: 0.3,
			fontSize: 10,
			color: "888888",
			italic: true,
		}
	);
}

/**
 * SLIDE 3: Supported Formats
 * @param {PptxGenJS} pptx
 */
function genSlide03(pptx) {
	const slide = pptx.addSlide({ sectionTitle: "Font Embedding" });
	slide.addNotes(
		"This slide shows supported font formats.\n" +
		"TTF and OTF are passed through directly.\n" +
		"WOFF is decompressed to TrueType.\n" +
		"EOT font data is extracted from the container."
	);

	// Title
	slide.addText("Supported Font Formats", {
		x: 0.5,
		y: 0.3,
		w: "90%",
		h: 0.5,
		fontSize: 24,
		bold: true,
		color: "363636",
	});

	// Format cards
	const formats = [
		{
			ext: "TTF",
			name: "TrueType Font",
			desc: "Most common font format, widely supported",
			color: "28A745",
		},
		{
			ext: "OTF",
			name: "OpenType Font",
			desc: "Advanced features, good cross-platform support",
			color: "17A2B8",
		},
		{
			ext: "WOFF",
			name: "Web Open Font Format",
			desc: "Compressed TTF/OTF, auto-decompressed",
			color: "6F42C1",
		},
		{
			ext: "EOT",
			name: "Embedded OpenType",
			desc: "Microsoft format, legacy support",
			color: "FD7E14",
		},
	];

	formats.forEach((format, idx) => {
		const col = idx % 2;
		const row = Math.floor(idx / 2);
		const x = 0.5 + col * 4.7;
		const y = 1.0 + row * 2.0;

		// Card background
		slide.addShape(pptx.ShapeType.rect, {
			x: x,
			y: y,
			w: 4.4,
			h: 1.7,
			fill: { color: "FFFFFF" },
			line: { color: "E0E0E0", width: 1 },
			shadow: {
				type: "outer",
				blur: 3,
				offset: 2,
				angle: 45,
				color: "000000",
				opacity: 0.1,
			},
		});

		// Format extension badge
		slide.addShape(pptx.ShapeType.rect, {
			x: x + 0.2,
			y: y + 0.2,
			w: 0.8,
			h: 0.5,
			fill: { color: format.color },
		});

		slide.addText(format.ext, {
			x: x + 0.2,
			y: y + 0.2,
			w: 0.8,
			h: 0.5,
			fontSize: 12,
			bold: true,
			color: "FFFFFF",
			align: "center",
			valign: "middle",
		});

		// Format name
		slide.addText(format.name, {
			x: x + 1.1,
			y: y + 0.2,
			w: 3,
			h: 0.5,
			fontSize: 14,
			bold: true,
			color: "333333",
			valign: "middle",
		});

		// Description
		slide.addText(format.desc, {
			x: x + 0.2,
			y: y + 0.85,
			w: 4,
			h: 0.7,
			fontSize: 11,
			color: "666666",
		});
	});

	// Auto-detection note
	slide.addShape(pptx.ShapeType.rect, {
		x: 0.5,
		y: 4.7,
		w: 9,
		h: 0.6,
		fill: { color: "FFF3CD" },
		line: { color: "FFEEBA", width: 1 },
	});

	slide.addText(
		"💡 Tip: Format is auto-detected from file headers if not specified in addFont() options",
		{
			x: 0.7,
			y: 4.7,
			w: 8.6,
			h: 0.6,
			fontSize: 11,
			color: "856404",
			valign: "middle",
		}
	);
}



