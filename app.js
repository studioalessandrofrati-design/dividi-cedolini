pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const pdfInput = document.getElementById('pdfInput');
const processBtn = document.getElementById('processBtn');
const logDiv = document.getElementById('log');

const cfRegex = /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/i;

pdfInput.addEventListener('change', () => {
  processBtn.disabled = !pdfInput.files.length;
});

function sanitizeFilename(text) {
  return text.trim().replace(/[^a-zA-Z0-9À-ÿ\s_-]/g, '').replace(/\s+/g, '_');
}

processBtn.addEventListener('click', async () => {
  const file = pdfInput.files[0];
  if (!file) return;

  processBtn.disabled = true;
  logDiv.style.display = 'block';
  logDiv.textContent = "Analisi del PDF in corso...";

  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdfJsDoc = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
    const pdfLibDoc = await PDFLib.PDFDocument.load(arrayBuffer);
    const totalPages = pdfJsDoc.numPages;

    const groups = [];
    let currentGroup = null;
    let multiPageCount = 0;

    for (let i = 1; i <= totalPages; i++) {
      const page = await pdfJsDoc.getPage(i);
      const textContent = await page.getTextContent();
      const items = textContent.items.map(item => item.str.trim()).filter(str => str.length > 0);

      const cfIndex = items.findIndex(str => cfRegex.test(str));

      let identifier = `Pagina_${i}`;
      let fileName = `Pagina_${i}`;

      if (cfIndex !== -1) {
        const cf = items[cfIndex].toUpperCase();
        const nomeDipendente = cfIndex >= 2 ? items[cfIndex - 2] : cf;
        const codDipendente = cfIndex >= 3 ? items[cfIndex - 3] : "";

        identifier = cf;
        const prefix = /^\d+$/.test(codDipendente) ? `${codDipendente}_` : "";
        fileName = sanitizeFilename(`${prefix}${nomeDipendente}`);
      }

      if (currentGroup && currentGroup.id === identifier) {
        currentGroup.pages.push(i - 1);
        multiPageCount++;
      } else {
        if (currentGroup) groups.push(currentGroup);
        currentGroup = { id: identifier, fileName: fileName, pages: [i - 1] };
      }
    }
    if (currentGroup) groups.push(currentGroup);

    logDiv.textContent = `Elaborate ${totalPages} pagine.\n` +
      `Generati ${groups.length} PDF singoli (${multiPageCount} pagine aggiuntive unite a cedolini doppi).\n` +
      `Creazione archivio ZIP...`;

    const zip = new JSZip();
    const usedNames = {};

    for (const group of groups) {
      const newPdf = await PDFLib.PDFDocument.create();
      const copiedPages = await newPdf.copyPages(pdfLibDoc, group.pages);
      copiedPages.forEach(p => newPdf.addPage(p));

      let finalName = group.fileName;
      if (usedNames[finalName]) {
        usedNames[finalName]++;
        finalName = `${finalName}_${usedNames[finalName]}`;
      } else {
        usedNames[finalName] = 1;
      }

      const pdfBytes = await newPdf.save();
      zip.file(`${finalName}.pdf`, pdfBytes);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(zipBlob);
    link.download = `Cedolini_${file.name.replace(/\.pdf$/i, '')}.zip`;
    link.click();

    logDiv.textContent += "\n\nCompletato! Il download dello ZIP è iniziato.";
  } catch (err) {
    logDiv.textContent = "Errore durante l'elaborazione: " + err.message;
  } finally {
    processBtn.disabled = false;
  }
});
