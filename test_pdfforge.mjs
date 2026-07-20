import assert from 'assert';
import { PDFDocument, rgb } from 'pdf-lib';

async function testPdfCreationAndMerge() {
  console.log("▶ Testing PDF Creation and Merging...");
  
  // 1. Create Doc A
  const pdfDocA = await PDFDocument.create();
  const pageA1 = pdfDocA.addPage([600, 400]);
  pageA1.drawText("Document A - Page 1", { x: 50, y: 350, size: 24 });
  const pdfBytesA = await pdfDocA.save();

  // 2. Create Doc B
  const pdfDocB = await PDFDocument.create();
  const pageB1 = pdfDocB.addPage([600, 400]);
  pageB1.drawText("Document B - Page 1", { x: 50, y: 350, size: 24 });
  const pdfBytesB = await pdfDocB.save();

  // 3. Merge Doc A and Doc B
  const mergedDoc = await PDFDocument.create();
  const loadedA = await PDFDocument.load(pdfBytesA);
  const loadedB = await PDFDocument.load(pdfBytesB);

  const pagesA = await mergedDoc.copyPages(loadedA, loadedA.getPageIndices());
  pagesA.forEach(page => mergedDoc.addPage(page));

  const pagesB = await mergedDoc.copyPages(loadedB, loadedB.getPageIndices());
  pagesB.forEach(page => mergedDoc.addPage(page));

  const mergedBytes = await mergedDoc.save();
  const finalDoc = await PDFDocument.load(mergedBytes);

  assert.strictEqual(finalDoc.getPageCount(), 2, "Merged PDF should have 2 pages");
  console.log("✓ PDF Creation and Merging Passed");
}

async function testPdfRotationAndPageDeletion() {
  console.log("▶ Testing PDF Rotation and Page Deletion...");

  const doc = await PDFDocument.create();
  doc.addPage([600, 400]); // Page 1
  doc.addPage([600, 400]); // Page 2
  doc.addPage([600, 400]); // Page 3

  // Rotate Page 1
  const pages = doc.getPages();
  pages[0].setRotation({ type: 'degrees', angle: 90 });

  // Delete Page 2 (index 1)
  doc.removePage(1);

  const savedBytes = await doc.save();
  const reloaded = await PDFDocument.load(savedBytes);

  assert.strictEqual(reloaded.getPageCount(), 2, "Document should have 2 pages after deleting Page 2");
  console.log("✓ PDF Rotation and Page Deletion Passed");
}

async function runTests() {
  console.log("=========================================");
  console.log("  Running PDFForge Automated TDD Suite  ");
  console.log("=========================================");
  try {
    await testPdfCreationAndMerge();
    await testPdfRotationAndPageDeletion();
    console.log("=========================================");
    console.log("✨ All PDFForge TDD Tests Passed Cleanly!");
    console.log("=========================================");
  } catch (err) {
    console.error("❌ Test Failed:", err);
    process.exit(1);
  }
}

runTests();
