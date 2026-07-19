'use client';

if (typeof Promise.withResolvers === 'undefined') {
  (Promise as any).withResolvers = function () {
    let resolve: any;
    let reject: any;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  File,
  Trash2,
  RotateCw,
  ArrowRight,
  ArrowLeft,
  Lock,
  Unlock,
  Settings,
  MessageSquare,
  Download,
  LayoutGrid,
  FileImage,
  Check,
  AlertCircle,
  Sparkles,
  Menu,
  X,
  User,
  Bot,
  Send,
  FileText,
  Moon,
  Sun,
  Loader2,
  HelpCircle,
  FileDown
} from 'lucide-react';

type ThemeName = 'space' | 'cyberpunk' | 'arcade' | 'modern';
type TabName = 'visual-edit' | 'split' | 'convert' | 'page-setup' | 'security' | 'ai';

interface WorkspaceFile {
  id: string;
  name: string;
  size: number;
  type: string;
  fileObject: File;
  pageCount: number;
}

interface WorkspacePage {
  id: string; // fileId_pageIndex
  fileId: string;
  fileName: string;
  pageIndex: number; // 0-indexed in the original file
  rotation: number;  // 0, 90, 180, 270
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export default function PDFForgePage() {
  // Navigation & Settings
  const [activeTab, setActiveTab] = useState<TabName>('visual-edit');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<ThemeName>('space');
  const [darkMode, setDarkMode] = useState<boolean>(true);

  // Dynamically loaded libraries
  const [pdfjs, setPdfjs] = useState<any>(null);
  const [pdfLib, setPdfLib] = useState<any>(null);
  const [JSZip, setJSZip] = useState<any>(null);
  const [libsLoading, setLibsLoading] = useState<boolean>(true);

  // Files & Pages workspace state
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [pages, setPages] = useState<WorkspacePage[]>([]);
  const [thumbnails, setThumbnails] = useState<{ [pageId: string]: string }>({});
  const [thumbnailLoading, setThumbnailLoading] = useState<{ [pageId: string]: boolean }>({});
  
  // Status and UI state
  const [appLoading, setAppLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'info' | 'success' | 'error' } | null>(null);
  
  // Tool-specific configurations
  // 1. Watermark & Page Numbers
  const [watermarkText, setWatermarkText] = useState<string>('');
  const [watermarkFontSize, setWatermarkFontSize] = useState<number>(45);
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(0.2);
  const [watermarkAngle, setWatermarkAngle] = useState<number>(45);
  const [addPageNumbers, setAddPageNumbers] = useState<boolean>(false);
  
  // 2. Security
  const [pdfPassword, setPdfPassword] = useState<string>('');
  const [decryptPassword, setDecryptPassword] = useState<string>('');
  const [isEncryptedUpload, setIsEncryptedUpload] = useState<boolean>(false);
  const [passwordRequestFile, setPasswordRequestFile] = useState<{ file: File; id: string } | null>(null);

  // 3. AI Doc Assistant
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: 'Hi there! I am your AI Document Assistant. Upload a PDF, select the AI Workspace tab, and we can summarize, ask questions, or extract tables from your documents!' }
  ]);
  const [inputMessage, setInputMessage] = useState<string>('');
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [extractedText, setExtractedText] = useState<string>('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Drag over state
  const [dragOver, setDragOver] = useState<boolean>(false);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  // Dynamic Library Loading on Client
  useEffect(() => {
    const loadLibraries = async () => {
      try {
        // Load PDFJS
        const pdfjsModule = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjsModule.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        setPdfjs(pdfjsModule);

        // Load PDF-Lib
        const pdfLibModule = await import('pdf-lib');
        setPdfLib(pdfLibModule);

        // Load JSZip
        const jszipModule = await import('jszip');
        setJSZip(jszipModule.default || jszipModule);

        setLibsLoading(false);
      } catch (err) {
        console.error('Failed to load libraries client-side:', err);
        showStatus('Failed to initialize PDF utilities. Please reload the page.', 'error');
        setLibsLoading(false);
      }
    };

    loadLibraries();

    // Load theme settings from localStorage
    const savedTheme = localStorage.getItem('pdf_theme') as ThemeName;
    const savedDarkMode = localStorage.getItem('pdf_dark_mode');
    if (savedTheme) setTheme(savedTheme);
    if (savedDarkMode) setDarkMode(savedDarkMode === 'true');
  }, []);

  // Save theme selections
  useEffect(() => {
    localStorage.setItem('pdf_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('pdf_dark_mode', String(darkMode));
  }, [darkMode]);

  // Scroll AI Chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMessages]);

  // Trigger thumbnail generation when pages structure changes
  useEffect(() => {
    if (pages.length === 0) return;
    
    // Generate thumbnails for pages that do not have them yet
    pages.forEach(p => {
      const pageId = p.id;
      if (!thumbnails[pageId] && !thumbnailLoading[pageId]) {
        generateThumbnail(p);
      }
    });
  }, [pages]);

  // Document text aggregation for AI whenever files change
  useEffect(() => {
    if (files.length === 0) {
      setExtractedText('');
      return;
    }
    extractTextFromWorkspace();
  }, [files]);

  // Utility to show alert feedback
  const showStatus = (text: string, type: 'info' | 'success' | 'error' = 'info') => {
    setStatusMessage({ text, type });
    if (type !== 'error') {
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  // PDF.js Page Thumbnail Generator
  const generateThumbnail = async (pageInfo: WorkspacePage) => {
    if (!pdfjs) return;
    
    const pageId = pageInfo.id;
    setThumbnailLoading(prev => ({ ...prev, [pageId]: true }));

    try {
      const workspaceFile = files.find(f => f.id === pageInfo.fileId);
      if (!workspaceFile) return;

      const fileBytes = await workspaceFile.fileObject.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(fileBytes) });
      const pdfDoc = await loadingTask.promise;
      const pdfPage = await pdfDoc.getPage(pageInfo.pageIndex + 1); // 1-indexed

      // Setup thumbnail viewport scale
      const scale = 0.45;
      const viewport = pdfPage.getViewport({ scale });

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not get canvas 2D context');

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      await pdfPage.render({ canvasContext: context, viewport }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

      setThumbnails(prev => ({ ...prev, [pageId]: dataUrl }));
    } catch (err: any) {
      console.error(`Failed to render thumbnail for page ${pageId}:`, err);
    } finally {
      setThumbnailLoading(prev => ({ ...prev, [pageId]: false }));
    }
  };

  // Text Extractor for AI Context
  const extractTextFromWorkspace = async () => {
    if (!pdfjs) return;

    try {
      let combinedText = '';
      for (const file of files) {
        const fileBytes = await file.fileObject.arrayBuffer();
        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(fileBytes) });
        const pdfDoc = await loadingTask.promise;

        combinedText += `\n[Document: ${file.name}]\n`;
        
        // Extract up to first 25 pages to prevent large sizes
        const pagesToExtract = Math.min(pdfDoc.numPages, 25);
        for (let i = 1; i <= pagesToExtract; i++) {
          try {
            const page = await pdfDoc.getPage(i);
            const textContent = await page.getTextContent();
            const textItems = textContent.items.map((item: any) => item.str).join(' ');
            if (textItems.trim()) {
              combinedText += `\n--- Page ${i} ---\n${textItems}\n`;
            }
          } catch (e) {
            console.error(`Failed text extraction on page ${i} of ${file.name}:`, e);
          }
        }
      }

      // Truncate to limit tokens if needed
      const maxLength = 120000; 
      if (combinedText.length > maxLength) {
        combinedText = combinedText.substring(0, maxLength) + '\n\n[Extracted Text Truncated due to size limits...]';
        showStatus('Very large document text was truncated for AI capability limits.', 'info');
      }
      
      setExtractedText(combinedText);
    } catch (err) {
      console.error('Failed to extract text from files:', err);
    }
  };

  // File Handling (Upload)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);

    let rawFiles: File[] = [];
    if ('files' in e.target && e.target.files) {
      rawFiles = Array.from(e.target.files);
    } else if ('dataTransfer' in e && e.dataTransfer.files) {
      rawFiles = Array.from(e.dataTransfer.files);
    }

    if (rawFiles.length === 0) return;
    setAppLoading(true);

    for (const rawFile of rawFiles) {
      const fileId = Math.random().toString(36).substring(7);

      // Handle PDF uploads
      if (rawFile.type === 'application/pdf' || rawFile.name.endsWith('.pdf')) {
        try {
          const arrayBuffer = await rawFile.arrayBuffer();
          
          // Test if password protected using pdf-lib or pdf.js
          let isProtected = false;
          try {
            await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
          } catch (err: any) {
            if (err.name === 'PasswordException') {
              isProtected = true;
            } else {
              throw err;
            }
          }

          if (isProtected) {
            setPasswordRequestFile({ file: rawFile, id: fileId });
            setAppLoading(false);
            return; // stop and wait for password
          }

          await addPdfFileToWorkspace(rawFile, fileId, arrayBuffer);
        } catch (err: any) {
          console.error(err);
          showStatus(`Error reading ${rawFile.name}: ${err.message}`, 'error');
        }
      } 
      // Handle Image uploads (converters)
      else if (rawFile.type.startsWith('image/')) {
        const newFile: WorkspaceFile = {
          id: fileId,
          name: rawFile.name,
          size: rawFile.size,
          type: rawFile.type,
          fileObject: rawFile,
          pageCount: 1
        };

        setFiles(prev => [...prev, newFile]);
        setPages(prev => [...prev, {
          id: `${fileId}_0`,
          fileId: fileId,
          fileName: rawFile.name,
          pageIndex: 0,
          rotation: 0
        }]);
      } else {
        showStatus(`Unsupported file format: ${rawFile.name}`, 'info');
      }
    }

    setAppLoading(false);
  };

  // Setup unencrypted PDF Workspace additions
  const addPdfFileToWorkspace = async (file: File, fileId: string, arrayBuffer: ArrayBuffer) => {
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdfDoc = await loadingTask.promise;
    const pageCount = pdfDoc.numPages;

    const newFile: WorkspaceFile = {
      id: fileId,
      name: file.name,
      size: file.size,
      type: file.type,
      fileObject: file,
      pageCount
    };

    setFiles(prev => [...prev, newFile]);

    // Create page references
    const newPages: WorkspacePage[] = [];
    for (let i = 0; i < pageCount; i++) {
      newPages.push({
        id: `${fileId}_${i}`,
        fileId: fileId,
        fileName: file.name,
        pageIndex: i,
        rotation: 0
      });
    }

    setPages(prev => [...prev, ...newPages]);
    showStatus(`Successfully added ${file.name} (${pageCount} pages).`, 'success');
  };

  // Handle encrypted file with password
  const handleDecryptRequest = async () => {
    if (!passwordRequestFile || !decryptPassword) return;
    setAppLoading(true);

    try {
      const rawFile = passwordRequestFile.file;
      const fileId = passwordRequestFile.id;
      const arrayBuffer = await rawFile.arrayBuffer();

      // Attempt to load using pdf-lib with password
      let pdfDoc;
      try {
        pdfDoc = await pdfLib.PDFDocument.load(arrayBuffer, { password: decryptPassword });
      } catch (err: any) {
        throw new Error('Invalid password. Please try again.');
      }

      // Check if unlocked, copy to unencrypted bytes
      const decryptedDoc = await pdfLib.PDFDocument.create();
      const copiedPages = await decryptedDoc.copyPages(pdfDoc, pdfDoc.getPageIndices());
      copiedPages.forEach((p: any) => decryptedDoc.addPage(p));
      const decryptedBytes = await decryptedDoc.save();

      // Convert decrypted bytes back into File object
      const decryptedFile = new (window as any).File([decryptedBytes], `unlocked_${rawFile.name}`, { type: 'application/pdf' });

      await addPdfFileToWorkspace(decryptedFile, fileId, decryptedBytes);
      setPasswordRequestFile(null);
      setDecryptPassword('');
    } catch (err: any) {
      console.error(err);
      showStatus(err.message || 'Failed to decrypt file.', 'error');
    } finally {
      setAppLoading(false);
    }
  };

  // Remove File from Workspace
  const handleRemoveFile = (fileId: string) => {
    setFiles(prev => prev.filter(f => f.id !== fileId));
    setPages(prev => prev.filter(p => p.fileId !== fileId));
    
    // Clear unused thumbnails
    setThumbnails(prev => {
      const clean = { ...prev };
      Object.keys(clean).forEach(k => {
        if (k.startsWith(fileId + '_')) {
          delete clean[k];
        }
      });
      return clean;
    });
  };

  // Visual Editing Actions
  const handleRotatePage = (pageId: string) => {
    setPages(prev => prev.map(p => {
      if (p.id === pageId) {
        const nextRotation = (p.rotation + 90) % 360;
        return { ...p, rotation: nextRotation };
      }
      return p;
    }));
  };

  const handleDeletePage = (pageId: string) => {
    setPages(prev => prev.filter(p => p.id !== pageId));
  };

  const handleMovePage = (index: number, direction: 'left' | 'right') => {
    if (direction === 'left' && index === 0) return;
    if (direction === 'right' && index === pages.length - 1) return;

    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    const reorderedPages = [...pages];
    const temp = reorderedPages[index];
    reorderedPages[index] = reorderedPages[targetIndex];
    reorderedPages[targetIndex] = temp;
    setPages(reorderedPages);
  };

  // Compile Final PDF (Merge, Reorder, Delete, Rotate, Watermark, Numbers, Encrypt)
  const handleExportPDF = async () => {
    if (pages.length === 0) {
      showStatus('No pages in workspace to export.', 'info');
      return;
    }
    setAppLoading(true);

    try {
      const finalDoc = await pdfLib.PDFDocument.create();
      
      // Cache loaded documents to save loading times
      const loadedDocs: { [fileId: string]: any } = {};
      for (const file of files) {
        const bytes = await file.fileObject.arrayBuffer();
        loadedDocs[file.id] = await pdfLib.PDFDocument.load(bytes);
      }

      // Copy pages in the ordered sequence
      for (const p of pages) {
        const originalDoc = loadedDocs[p.fileId];
        if (!originalDoc) continue;

        // Visual edit tab rotation or normal
        const [copiedPage] = await finalDoc.copyPages(originalDoc, [p.pageIndex]);
        if (p.rotation !== 0) {
          copiedPage.setRotation(pdfLib.degrees(p.rotation));
        }
        finalDoc.addPage(copiedPage);
      }

      const totalPages = finalDoc.getPageCount();

      // Apply Page Numbers (Page Setup Tab)
      if (addPageNumbers) {
        const font = await finalDoc.embedFont(pdfLib.StandardFonts.Helvetica);
        for (let i = 0; i < totalPages; i++) {
          const page = finalDoc.getPage(i);
          const { width, height } = page.getSize();
          const label = `Page ${i + 1} of ${totalPages}`;
          const size = 10;
          const textWidth = font.widthOfTextAtSize(label, size);
          page.drawText(label, {
            x: width - textWidth - 30,
            y: 25,
            size: size,
            font: font,
            color: pdfLib.rgb(0.4, 0.4, 0.4)
          });
        }
      }

      // Apply Watermark (Page Setup Tab)
      if (watermarkText) {
        const font = await finalDoc.embedFont(pdfLib.StandardFonts.HelveticaBold);
        for (let i = 0; i < totalPages; i++) {
          const page = finalDoc.getPage(i);
          const { width, height } = page.getSize();
          const size = watermarkFontSize;
          const textWidth = font.widthOfTextAtSize(watermarkText, size);
          
          page.drawText(watermarkText, {
            x: (width - textWidth) / 2,
            y: (height - size) / 2,
            size: size,
            font: font,
            color: pdfLib.rgb(0.7, 0.7, 0.7),
            opacity: watermarkOpacity,
            rotate: pdfLib.degrees(watermarkAngle)
          });
        }
      }

      // Apply Password Security (Security Tab)
      if (pdfPassword) {
        finalDoc.encrypt({
          userPassword: pdfPassword,
          ownerPassword: pdfPassword,
          permissions: {
            printing: 'highResolution',
            modifying: false,
            copying: false
          }
        });
      }

      // Save and Download
      const finalBytes = await finalDoc.save();
      downloadBlob(new Blob([finalBytes], { type: 'application/pdf' }), 'forged_document.pdf');
      showStatus('Successfully compiled and exported PDF.', 'success');
    } catch (err: any) {
      console.error('Export failed:', err);
      showStatus(`Compilation failed: ${err.message}`, 'error');
    } finally {
      setAppLoading(false);
    }
  };

  // Split PDF operation
  const handleSplitPDF = async (mode: 'all' | 'custom', customRange: string = '') => {
    if (files.length === 0) {
      showStatus('Please upload a PDF file to split.', 'info');
      return;
    }
    setAppLoading(true);

    try {
      // Split takes the FIRST uploaded file in queue
      const targetFile = files[0];
      const bytes = await targetFile.fileObject.arrayBuffer();
      const originalDoc = await pdfLib.PDFDocument.load(bytes);
      const totalPages = originalDoc.getPageCount();

      if (mode === 'all') {
        // Split every single page into its own PDF
        const zip = new JSZip();
        for (let i = 0; i < totalPages; i++) {
          const doc = await pdfLib.PDFDocument.create();
          const [page] = await doc.copyPages(originalDoc, [i]);
          doc.addPage(page);
          const pageBytes = await doc.save();
          zip.file(`page_${i + 1}.pdf`, pageBytes);
        }
        
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        downloadBlob(zipBlob, `${targetFile.name}_split_pages.zip`);
        showStatus('Successfully split PDF into separate pages.', 'success');
      } else {
        // Custom split range (e.g. 1-3, 5)
        if (!customRange.trim()) {
          showStatus('Please specify page numbers to extract.', 'info');
          setAppLoading(false);
          return;
        }

        const selectedPages: number[] = [];
        const sections = customRange.split(',');
        
        for (const section of sections) {
          if (section.includes('-')) {
            const [start, end] = section.split('-').map(n => parseInt(n.trim()));
            if (!isNaN(start) && !isNaN(end)) {
              for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
                if (i >= 1 && i <= totalPages) selectedPages.push(i - 1);
              }
            }
          } else {
            const num = parseInt(section.trim());
            if (!isNaN(num) && num >= 1 && num <= totalPages) {
              selectedPages.push(num - 1);
            }
          }
        }

        if (selectedPages.length === 0) {
          showStatus('No valid page indexes found in selection range.', 'error');
          setAppLoading(false);
          return;
        }

        const doc = await pdfLib.PDFDocument.create();
        const copied = await doc.copyPages(originalDoc, selectedPages);
        copied.forEach((p: any) => doc.addPage(p));
        
        const outputBytes = await doc.save();
        downloadBlob(new Blob([outputBytes], { type: 'application/pdf' }), `extracted_${targetFile.name}`);
        showStatus(`Extracted ${selectedPages.length} pages successfully.`, 'success');
      }
    } catch (err: any) {
      console.error(err);
      showStatus(`Split failed: ${err.message}`, 'error');
    } finally {
      setAppLoading(false);
    }
  };

  // Convert PDF pages to images (packed in ZIP)
  const handlePDFToImages = async () => {
    if (files.length === 0) {
      showStatus('Please upload a PDF file to convert to images.', 'info');
      return;
    }
    setAppLoading(true);

    try {
      const targetFile = files[0];
      const fileBytes = await targetFile.fileObject.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(fileBytes) });
      const pdfDoc = await loadingTask.promise;
      const zip = new JSZip();

      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        // Render in high DPI
        const scale = 2.0; 
        const viewport = page.getViewport({ scale });
        
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) continue;
        
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        
        await page.render({ canvasContext: context, viewport }).promise;
        
        // Convert canvas image bytes
        const blobPromise = new Promise<Blob | null>((resolve) => {
          canvas.toBlob(resolve, 'image/png');
        });
        const blob = await blobPromise;
        if (blob) {
          zip.file(`page_${i}.png`, blob);
        }
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `${targetFile.name}_pages_png.zip`);
      showStatus('Converted PDF pages to ZIP image archive.', 'success');
    } catch (err: any) {
      console.error(err);
      showStatus(`Image conversion failed: ${err.message}`, 'error');
    } finally {
      setAppLoading(false);
    }
  };

  // Helper trigger browser downloads
  const downloadBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // OpenRouter Chat API trigger
  const handleSendMessage = async (customPrompt?: string) => {
    const promptToSend = customPrompt || inputMessage;
    if (!promptToSend.trim()) return;

    if (!extractedText) {
      showStatus('Please upload a text-containing PDF to query or chat with.', 'info');
      return;
    }

    setAiLoading(true);
    if (!customPrompt) {
      setInputMessage('');
    }

    // Append user message
    const userMsg: ChatMessage = { role: 'user', content: promptToSend };
    setAiMessages(prev => [...prev, userMsg]);

    try {
      const systemInstruction = `You are an expert AI Document Assistant. You analyze the user's PDF document and answer questions accurately. 
Below is the text extracted from the user's uploaded document(s). Use this text content as the ground truth context for your answers. 
If the user asks for tables, extract them and format as clear Markdown tables. If the user asks for summaries, provide structured bulleted items.
Always refer to details found in the text context.

--- EXTRACTED PDF TEXT CONTEXT ---
${extractedText}
---------------------------------`;

      // Call route endpoint `/api/ai`
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            ...aiMessages.filter(m => m.role !== 'assistant' || m.content.length < 500).slice(-4), // trim history context
            userMsg
          ],
          systemInstruction
        })
      });

      if (response.ok) {
        const data = await response.json();
        setAiMessages(prev => [...prev, { role: 'assistant', content: data.content }]);
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Server response failed');
      }
    } catch (err: any) {
      console.error(err);
      setAiMessages(prev => [...prev, { role: 'assistant', content: `Sorry, I encountered an error querying the model: ${err.message}. Make sure OPENROUTER_API_KEY is configured correctly.` }]);
    } finally {
      setAiLoading(false);
    }
  };

  // Trigger quick summary prompts
  const triggerPresetPrompt = (preset: string) => {
    let prompt = '';
    if (preset === 'summarize') prompt = 'Please provide a comprehensive summary of this document, outlining its primary key topics, goals, and conclusions.';
    if (preset === 'actions') prompt = 'Extract all action items, tasks, next steps, or deadlines specified in this document as a clean list.';
    if (preset === 'tables') prompt = 'Identify any data tables or tabular information in this text and format them into clear Markdown tables.';
    handleSendMessage(prompt);
  };

  // Clear workspace
  const handleClearWorkspace = () => {
    if (window.confirm('Are you sure you want to clear your current workspace? All files and configurations will be reset.')) {
      setFiles([]);
      setPages([]);
      setThumbnails({});
      setWatermarkText('');
      setPdfPassword('');
      setDecryptPassword('');
      setIsEncryptedUpload(false);
      setAddPageNumbers(false);
      setAiMessages([
        { role: 'assistant', content: 'Workspace cleared. Ready to start again! Upload files above and select a tool.' }
      ]);
    }
  };

  return (
    <div className={`theme-container theme-${theme} ${darkMode ? 'mode-dark' : 'mode-light'} flex flex-col md:flex-row min-h-screen text-inherit font-sans transition-all`}>
      
      {/* SIDEBAR NAVIGATION (Desktop) */}
      <aside className="hidden md:flex flex-col w-64 border-r border-inherit bg-slate-500/2 h-screen sticky top-0 shrink-0 justify-between">
        <div>
          {/* Logo Branding */}
          <div className="p-6 border-b border-inherit flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg theme-accent-bg flex items-center justify-center text-white font-bold text-lg shadow-lg select-none">
              P
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">PDFForge</h1>
              <p className="text-[10px] uppercase font-bold tracking-wider theme-text-dim font-mono">PDF Workspace</p>
            </div>
          </div>

          {/* Tab buttons */}
          <nav className="p-4 flex flex-col gap-1 text-sm font-semibold">
            {([
              { id: 'visual-edit', label: 'Merge & Reorder', subtitle: 'Organize pages visually', icon: <LayoutGrid size={18} /> },
              { id: 'split', label: 'Split PDF', subtitle: 'Extract custom page ranges', icon: <ArrowRight size={18} /> },
              { id: 'convert', label: 'Convert PDF', subtitle: 'PDF to Images & PNG to PDF', icon: <FileImage size={18} /> },
              { id: 'page-setup', label: 'Setup Layout', subtitle: 'Watermarks & Page Numbers', icon: <Settings size={18} /> },
              { id: 'security', label: 'Protect & Unlock', subtitle: 'Encryption & Password settings', icon: <Lock size={18} /> },
              { id: 'ai', label: 'AI Workspace', subtitle: 'Chat with your document', icon: <Sparkles size={18} /> }
            ] as const).map((lnk) => (
              <button
                key={lnk.id}
                onClick={() => {
                  setActiveTab(lnk.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-all ${
                  activeTab === lnk.id
                    ? 'theme-accent-bg text-white shadow-md'
                    : 'hover:bg-slate-500/10 theme-text-muted hover:text-inherit'
                }`}
              >
                <div className={activeTab === lnk.id ? 'text-white' : 'theme-text-dim'}>
                  {lnk.icon}
                </div>
                <div>
                  <div className="font-bold text-xs">{lnk.label}</div>
                  <div className="text-[10px] font-medium opacity-80 leading-tight">{lnk.subtitle}</div>
                </div>
              </button>
            ))}
          </nav>
        </div>

        {/* Theme Toggles & Bottom settings */}
        <div className="p-4 border-t border-inherit flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-semibold theme-text-muted">
            <span>Active Theme</span>
            <div className="flex gap-1 bg-black/20 p-0.5 rounded-md">
              {(['space', 'cyberpunk', 'arcade', 'modern'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  className={`px-1.5 py-0.5 rounded uppercase text-[9px] font-bold ${theme === t ? 'bg-indigo-600 text-white' : 'hover:text-inherit'}`}
                >
                  {t.substring(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="theme-text-muted">Appearance</span>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-1 rounded-md hover:bg-slate-500/15 transition-colors"
            >
              {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE HEADER */}
      <header className="md:hidden flex items-center justify-between p-4 border-b border-inherit bg-slate-500/5 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg theme-accent-bg flex items-center justify-center text-white font-bold shadow-md">
            P
          </div>
          <div>
            <h1 className="text-sm font-bold leading-none">PDFForge</h1>
            <p className="text-[9px] font-mono theme-text-dim mt-0.5">PDF Workspace</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-1.5 rounded-md hover:bg-slate-500/15"
          >
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-md hover:bg-slate-500/15"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* MOBILE DRAWER NAVIGATION */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-[64px] bottom-0 z-40 bg-[var(--bg-color)]/95 backdrop-blur-lg border-t border-inherit flex flex-col justify-between overflow-y-auto">
          <nav className="p-4 flex flex-col gap-2">
            {([
              { id: 'visual-edit', label: 'Merge & Reorder', icon: <LayoutGrid size={18} /> },
              { id: 'split', label: 'Split PDF', icon: <ArrowRight size={18} /> },
              { id: 'convert', label: 'Convert PDF', icon: <FileImage size={18} /> },
              { id: 'page-setup', label: 'Setup Layout', icon: <Settings size={18} /> },
              { id: 'security', label: 'Protect & Unlock', icon: <Lock size={18} /> },
              { id: 'ai', label: 'AI Workspace', icon: <Sparkles size={18} /> }
            ] as const).map((lnk) => (
              <button
                key={lnk.id}
                onClick={() => {
                  setActiveTab(lnk.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl text-left transition-all ${
                  activeTab === lnk.id ? 'theme-accent-bg text-white shadow-md' : 'theme-text-muted hover:text-inherit'
                }`}
              >
                {lnk.icon}
                <span className="font-bold text-sm">{lnk.label}</span>
              </button>
            ))}
          </nav>

          <div className="p-6 border-t border-inherit flex justify-between items-center">
            <span className="text-xs font-semibold theme-text-muted">Theme Selection</span>
            <div className="flex gap-2">
              {(['space', 'cyberpunk', 'arcade', 'modern'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  className={`px-2 py-1 rounded text-xs uppercase font-bold border border-inherit ${theme === t ? 'bg-indigo-600 text-white' : ''}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTAINER */}
      <main className="flex-1 flex flex-col p-4 md:p-8 overflow-y-auto max-w-7xl mx-auto w-full gap-6">
        
        {/* Global Notifications */}
        {statusMessage && (
          <div className={`p-4 rounded-xl flex items-start gap-3 border ${
            statusMessage.type === 'success' ? 'bg-green-500/10 border-green-500/20 text-green-400' :
            statusMessage.type === 'error' ? 'bg-red-500/10 border-red-500/20 text-red-400' :
            'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'
          }`}>
            <AlertCircle className="shrink-0 mt-0.5" size={16} />
            <div className="text-xs font-semibold">{statusMessage.text}</div>
          </div>
        )}

        {/* Dynamic Libraries Loader Notification */}
        {libsLoading && (
          <div className="p-4 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 flex items-center gap-3">
            <Loader2 className="animate-spin shrink-0" size={16} />
            <div className="text-xs font-semibold">Initializing browser-native PDF parser and editor components...</div>
          </div>
        )}

        {/* Password decryption Prompt Modal overlay */}
        {passwordRequestFile && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="glass-card max-w-md w-full p-6 flex flex-col gap-4 border border-inherit shadow-2xl">
              <div className="flex items-center gap-3 text-red-500 font-bold">
                <Lock size={20} />
                <span>Password Protected File</span>
              </div>
              <p className="text-xs theme-text-muted">
                The file <strong>{passwordRequestFile.file.name}</strong> is encrypted. Please enter its password to unlock it in your local workspace.
              </p>
              <input
                type="password"
                placeholder="Enter password"
                value={decryptPassword}
                onChange={e => setDecryptPassword(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleDecryptRequest()}
                className="w-full px-4 py-2.5 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-sm font-semibold"
              />
              <div className="flex gap-3 justify-end text-xs font-bold mt-2">
                <button
                  onClick={() => setPasswordRequestFile(null)}
                  className="px-4 py-2 rounded-lg hover:bg-slate-500/10 theme-text-muted transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDecryptRequest}
                  className="px-5 py-2 rounded-lg theme-accent-bg text-white shadow-md hover:opacity-90 transition-all"
                >
                  Unlock & Import
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Workspace Drag & Drop Upload Zone */}
        {!libsLoading && (
          <label
            htmlFor="file-input"
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleFileChange}
            className={`border-2 border-dashed rounded-2xl p-6 md:p-10 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
              dragOver ? 'border-indigo-500 bg-indigo-500/5' : 'border-inherit hover:border-slate-500 bg-slate-500/5'
            }`}
          >
            <input
              type="file"
              id="file-input"
              multiple
              accept="application/pdf,image/png,image/jpeg"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="w-12 h-12 rounded-full theme-accent-glow flex items-center justify-center text-[var(--accent-color)]">
              {appLoading ? <Loader2 className="animate-spin" size={24} /> : <Upload size={24} />}
            </div>
            <div>
              <h3 className="font-bold text-sm">Upload PDF or Image files</h3>
              <p className="text-xs theme-text-muted mt-1">Drag & drop files here or click to browse. Max size 25MB.</p>
            </div>
          </label>
        )}

        {/* ACTIVE FILE LIST QUEUE */}
        {files.length > 0 && (
          <section className="glass-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-inherit pb-2">
              <h3 className="text-xs uppercase font-bold tracking-wider theme-text-dim">Workspace Files ({files.length})</h3>
              <button
                onClick={handleClearWorkspace}
                className="text-xs font-bold text-red-500 hover:underline flex items-center gap-1.5"
              >
                <Trash2 size={13} />
                Clear Workspace
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-36 overflow-y-auto">
              {files.map(f => (
                <div key={f.id} className="p-2.5 rounded-lg border border-inherit bg-black/10 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5 truncate max-w-[80%]">
                    <FileText size={15} className="theme-text-dim shrink-0" />
                    <span className="font-bold truncate" title={f.name}>{f.name}</span>
                    <span className="text-[10px] theme-text-dim shrink-0">
                      ({f.pageCount} page{f.pageCount > 1 ? 's' : ''} • {(f.size / (1024 * 1024)).toFixed(2)} MB)
                    </span>
                  </div>
                  <button
                    onClick={() => handleRemoveFile(f.id)}
                    className="p-1 hover:bg-red-500/10 text-red-500 rounded-md transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* DYNAMIC WORKSPACE BODY BASED ON ACTIVE TAB */}
        {!libsLoading && (
          <section className="flex-1 flex flex-col gap-6">
            
            {/* TAB: VISUAL PAGE GRID EDITOR */}
            {activeTab === 'visual-edit' && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Merge, Reorder, & Organize Pages</h2>
                    <p className="text-xs theme-text-muted">Drag or use page actions to rearrange your document before compiling.</p>
                  </div>
                  {pages.length > 0 && (
                    <button
                      onClick={handleExportPDF}
                      disabled={appLoading}
                      className="px-5 py-2.5 rounded-xl theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center gap-2 self-start sm:self-auto disabled:opacity-50"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                      Export Combined PDF
                    </button>
                  )}
                </div>

                {pages.length === 0 ? (
                  <div className="h-64 border border-inherit rounded-2xl flex flex-col items-center justify-center theme-text-dim text-center p-6 bg-black/5">
                    <LayoutGrid size={40} className="mb-3 opacity-60" />
                    <p className="font-bold text-sm">Visual Editor Workspace Empty</p>
                    <p className="text-xs mt-1">Upload a PDF to view and reorder pages visually.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {pages.map((p, index) => {
                      const pageId = p.id;
                      const hasThumb = !!thumbnails[pageId];
                      return (
                        <div key={pageId} className="glass-card flex flex-col border border-inherit overflow-hidden group shadow-md hover:shadow-lg transition-shadow">
                          {/* Page Thumbnail Container */}
                          <div className="aspect-[3/4] bg-black/30 relative flex items-center justify-center overflow-hidden border-b border-inherit">
                            {!hasThumb ? (
                              <div className="flex flex-col items-center gap-2">
                                <Loader2 className="animate-spin theme-text-dim" size={18} />
                                <span className="text-[9px] uppercase font-bold tracking-wider theme-text-dim">Rendering</span>
                              </div>
                            ) : (
                              <img
                                src={thumbnails[pageId]}
                                alt={`Page ${p.pageIndex + 1}`}
                                className="w-full h-full object-contain transition-transform"
                                style={{ transform: `rotate(${p.rotation}deg)` }}
                              />
                            )}
                            <span className="absolute top-2 left-2 bg-black/60 px-2 py-0.5 rounded-md text-[9px] font-bold font-mono">
                              Page {index + 1}
                            </span>
                            
                            {/* Rotation overlay button */}
                            <button
                              onClick={() => handleRotatePage(pageId)}
                              className="absolute top-2 right-2 bg-black/60 hover:bg-black/80 text-white p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Rotate Page"
                            >
                              <RotateCw size={12} />
                            </button>
                          </div>

                          {/* Reordering Controls */}
                          <div className="p-2 bg-black/10 flex items-center justify-between text-xs">
                            <span className="text-[9px] theme-text-dim truncate max-w-[50%] font-mono" title={p.fileName}>
                              {p.fileName}
                            </span>
                            
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => handleMovePage(index, 'left')}
                                disabled={index === 0}
                                className="p-1.5 bg-black/20 hover:bg-slate-500/15 border border-inherit rounded disabled:opacity-30 flex items-center justify-center text-inherit min-w-[28px] h-[28px]"
                                title="Move Left"
                              >
                                <ArrowLeft size={12} />
                              </button>
                              <button
                                onClick={() => handleMovePage(index, 'right')}
                                disabled={index === pages.length - 1}
                                className="p-1.5 bg-black/20 hover:bg-slate-500/15 border border-inherit rounded disabled:opacity-30 flex items-center justify-center text-inherit min-w-[28px] h-[28px]"
                                title="Move Right"
                              >
                                <ArrowRight size={12} />
                              </button>
                              <button
                                onClick={() => handleDeletePage(pageId)}
                                className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 rounded flex items-center justify-center min-w-[28px] h-[28px]"
                                title="Delete Page"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB: SPLIT & EXTRACT */}
            {activeTab === 'split' && (
              <div className="glass-card p-6 flex flex-col gap-6 border border-inherit">
                <div>
                  <h2 className="text-lg font-bold">Split & Extract Pages</h2>
                  <p className="text-xs theme-text-muted">Separate a large PDF into individual page files, or extract a specific subset.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Mode 1: Split All */}
                  <div className="p-4 rounded-xl border border-inherit bg-black/10 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm">Split All Pages</h3>
                      <p className="text-xs theme-text-muted mt-1">Converts every single page of the uploaded PDF into its own separate PDF document, packaged in a single ZIP download.</p>
                    </div>
                    <button
                      onClick={() => handleSplitPDF('all')}
                      disabled={appLoading || files.length === 0}
                      className="w-full py-2.5 rounded-lg theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <FileDown size={14} />}
                      Split Document to ZIP
                    </button>
                  </div>

                  {/* Mode 2: Custom Extract Range */}
                  <div className="p-4 rounded-xl border border-inherit bg-black/10 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm">Extract Custom Ranges</h3>
                      <p className="text-xs theme-text-muted mt-1">Specify page range sequences to extract into a single combined output document.</p>
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] uppercase font-bold tracking-wider theme-text-dim">Page Selection</label>
                      <input
                        type="text"
                        id="custom-range"
                        placeholder="e.g. 1-3, 5, 8-10"
                        className="px-3 py-2 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-xs font-semibold"
                      />
                    </div>
                    <button
                      onClick={() => {
                        const input = document.getElementById('custom-range') as HTMLInputElement;
                        handleSplitPDF('custom', input?.value || '');
                      }}
                      disabled={appLoading || files.length === 0}
                      className="w-full py-2.5 rounded-lg theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                      Extract Pages
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: CONVERTER UTILITIES */}
            {activeTab === 'convert' && (
              <div className="glass-card p-6 flex flex-col gap-6 border border-inherit">
                <div>
                  <h2 className="text-lg font-bold">PDF Format Converters</h2>
                  <p className="text-xs theme-text-muted">Convert images to high-resolution PDFs, or export PDF pages to PNG image files.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* JPG/PNG to PDF */}
                  <div className="p-4 rounded-xl border border-inherit bg-black/10 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm">Images to PDF</h3>
                      <p className="text-xs theme-text-muted mt-1">Combines uploaded JPG or PNG files directly into pages of a clean PDF document, maintaining original image resolutions.</p>
                      <div className="mt-3 flex flex-wrap gap-1 text-[10px] font-mono text-indigo-400">
                        {files.filter(f => f.type.startsWith('image/')).map(f => (
                          <span key={f.id} className="px-1.5 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20">{f.name}</span>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={handleExportPDF}
                      disabled={appLoading || files.filter(f => f.type.startsWith('image/')).length === 0}
                      className="w-full py-2.5 rounded-lg theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                      Convert Images to PDF
                    </button>
                  </div>

                  {/* PDF to Image */}
                  <div className="p-4 rounded-xl border border-inherit bg-black/10 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm">PDF to PNG Images</h3>
                      <p className="text-xs theme-text-muted mt-1">Converts all PDF pages into separate high-resolution PNG image files, packaged as a single ZIP folder download.</p>
                    </div>
                    <button
                      onClick={handlePDFToImages}
                      disabled={appLoading || files.length === 0}
                      className="w-full py-2.5 rounded-lg theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <FileImage size={14} />}
                      Convert PDF Pages to PNG
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SETUP LAYOUT (WATERMARK / PAGE NUMBERS) */}
            {activeTab === 'page-setup' && (
              <div className="glass-card p-6 flex flex-col gap-6 border border-inherit">
                <div>
                  <h2 className="text-lg font-bold">Add Watermarks & Page Numbers</h2>
                  <p className="text-xs theme-text-muted">Overlay text, dynamic page count values, or watermark headings onto your PDF pages.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Configuration Input */}
                  <div className="flex flex-col gap-4 border-r border-inherit pr-0 md:pr-6">
                    <h3 className="font-bold text-sm border-b border-inherit pb-2">Layout Settings</h3>
                    
                    {/* Watermark Section */}
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] uppercase font-bold tracking-wider theme-text-dim">Watermark Text</label>
                      <input
                        type="text"
                        placeholder="e.g. CONFIDENTIAL / DRAFT"
                        value={watermarkText}
                        onChange={e => setWatermarkText(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-xs font-semibold"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[9px] uppercase font-bold tracking-wider theme-text-dim">Font Size</label>
                        <input
                          type="number"
                          value={watermarkFontSize}
                          onChange={e => setWatermarkFontSize(parseInt(e.target.value) || 12)}
                          className="px-3 py-1.5 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-xs font-semibold"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[9px] uppercase font-bold tracking-wider theme-text-dim">Opacity (0-1)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="1"
                          value={watermarkOpacity}
                          onChange={e => setWatermarkOpacity(parseFloat(e.target.value) || 0.1)}
                          className="px-3 py-1.5 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-xs font-semibold"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[9px] uppercase font-bold tracking-wider theme-text-dim">Angle (deg)</label>
                        <input
                          type="number"
                          value={watermarkAngle}
                          onChange={e => setWatermarkAngle(parseInt(e.target.value) || 0)}
                          className="px-3 py-1.5 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-xs font-semibold"
                        />
                      </div>
                    </div>

                    {/* Page Numbers Toggle */}
                    <div className="flex items-center gap-3 border-t border-inherit pt-3">
                      <input
                        type="checkbox"
                        id="add-page-numbers"
                        checked={addPageNumbers}
                        onChange={e => setAddPageNumbers(e.target.checked)}
                        className="rounded border-inherit bg-black/20 text-indigo-600 focus:ring-indigo-500"
                      />
                      <label htmlFor="add-page-numbers" className="text-xs font-semibold cursor-pointer">
                        Add footer page numbering (e.g. Page X of Y)
                      </label>
                    </div>
                  </div>

                  {/* Preview / Action */}
                  <div className="flex flex-col justify-between gap-4">
                    <div className="p-4 rounded-xl border border-inherit bg-black/10 flex-1 flex flex-col justify-center items-center text-center">
                      <HelpCircle size={28} className="theme-text-dim opacity-70 mb-2" />
                      <h4 className="font-bold text-xs">PDF Generation Options</h4>
                      <p className="text-[11px] theme-text-muted mt-1 max-w-[80%]">
                        Configured watermarks and page numbers will render dynamically on the exported document.
                      </p>
                    </div>
                    
                    <button
                      onClick={handleExportPDF}
                      disabled={appLoading || files.length === 0}
                      className="w-full py-2.5 rounded-lg theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                      Export Document with Layout
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: PROTECTION & DECRYPTION (SECURITY) */}
            {activeTab === 'security' && (
              <div className="glass-card p-6 flex flex-col gap-6 border border-inherit">
                <div>
                  <h2 className="text-lg font-bold">PDF Encryption & Decryption</h2>
                  <p className="text-xs theme-text-muted">Encrypt document files with a custom user password, or clear passwords from imported files.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Encrypt PDF */}
                  <div className="p-4 rounded-xl border border-inherit bg-black/10 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm">Protect with Password</h3>
                      <p className="text-xs theme-text-muted mt-1">Encrypts the exported PDF document with user-level 128-bit encryption permissions. PDF viewers will request this password upon loading.</p>
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] uppercase font-bold tracking-wider theme-text-dim">Set Password</label>
                      <input
                        type="password"
                        placeholder="Enter password key"
                        value={pdfPassword}
                        onChange={e => setPdfPassword(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-xs font-semibold"
                      />
                    </div>
                    <button
                      onClick={handleExportPDF}
                      disabled={appLoading || !pdfPassword || files.length === 0}
                      className="w-full py-2.5 rounded-lg theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <Lock size={14} />}
                      Export Encrypted PDF
                    </button>
                  </div>

                  {/* Decrypt PDF */}
                  <div className="p-4 rounded-xl border border-inherit bg-black/10 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm">Remove Password Protection</h3>
                      <p className="text-xs theme-text-muted mt-1">
                        If you have imported password-unlocked PDFs in the workspace, you can save them back without encryption.
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-black/20 border border-inherit flex items-center gap-2.5 text-xs text-green-400">
                      <Unlock size={14} />
                      <span>Unlocked workspace files are automatically cleared of encryption on export.</span>
                    </div>
                    <button
                      onClick={handleExportPDF}
                      disabled={appLoading || files.length === 0}
                      className="w-full py-2.5 rounded-lg theme-accent-bg text-white font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {appLoading ? <Loader2 className="animate-spin" size={14} /> : <Unlock size={14} />}
                      Export Decrypted PDF
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: AI DOCUMENT ASSISTANT WORKSPACE */}
            {activeTab === 'ai' && (
              <div className="glass-card flex flex-col h-[550px] border border-inherit overflow-hidden">
                {/* AI Chat Header */}
                <div className="p-4 border-b border-inherit bg-black/10 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="text-purple-400" size={18} />
                    <div>
                      <h3 className="font-bold text-xs leading-none">AI Document Chat</h3>
                      <p className="text-[10px] theme-text-dim mt-0.5">Powered by OpenRouter fallback models</p>
                    </div>
                  </div>
                  
                  {extractedText ? (
                    <span className="text-[9px] px-2 py-0.5 rounded-md bg-green-500/15 text-green-400 font-bold border border-green-500/20 uppercase font-mono">
                      Context Ready
                    </span>
                  ) : (
                    <span className="text-[9px] px-2 py-0.5 rounded-md bg-red-500/15 text-red-400 font-bold border border-red-500/20 uppercase font-mono">
                      No PDF context
                    </span>
                  )}
                </div>

                {/* AI Preset Shortcuts */}
                {extractedText && (
                  <div className="px-4 py-2 border-b border-inherit bg-black/5 flex flex-wrap gap-2 shrink-0 text-xs">
                    <button
                      onClick={() => triggerPresetPrompt('summarize')}
                      disabled={aiLoading}
                      className="px-2.5 py-1 rounded bg-slate-500/10 hover:bg-slate-500/20 border border-inherit font-semibold text-[10px]"
                    >
                      Summarize Document
                    </button>
                    <button
                      onClick={() => triggerPresetPrompt('actions')}
                      disabled={aiLoading}
                      className="px-2.5 py-1 rounded bg-slate-500/10 hover:bg-slate-500/20 border border-inherit font-semibold text-[10px]"
                    >
                      Extract Action Items
                    </button>
                    <button
                      onClick={() => triggerPresetPrompt('tables')}
                      disabled={aiLoading}
                      className="px-2.5 py-1 rounded bg-slate-500/10 hover:bg-slate-500/20 border border-inherit font-semibold text-[10px]"
                    >
                      Extract Data Tables
                    </button>
                  </div>
                )}

                {/* Message display panel */}
                <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-4 text-xs">
                  {aiMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex gap-3 max-w-[85%] ${
                        msg.role === 'user' ? 'self-end flex-row-reverse' : 'self-start'
                      }`}
                    >
                      <div className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center ${
                        msg.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-purple-600 text-white'
                      }`}>
                        {msg.role === 'user' ? <User size={13} /> : <Bot size={13} />}
                      </div>
                      
                      <div className={`p-3 rounded-xl border ${
                        msg.role === 'user'
                          ? 'bg-indigo-500/10 border-indigo-500/20'
                          : 'bg-black/10 border-inherit whitespace-pre-wrap leading-relaxed'
                      }`}>
                        {msg.content}
                      </div>
                    </div>
                  ))}
                  
                  {aiLoading && (
                    <div className="flex gap-3 max-w-[80%] self-start">
                      <div className="w-6 h-6 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                        <Bot size={13} />
                      </div>
                      <div className="p-3 rounded-xl border bg-black/10 border-inherit flex items-center gap-2">
                        <Loader2 className="animate-spin text-purple-400" size={14} />
                        <span className="theme-text-dim text-[11px]">Analyzing context and reasoning...</span>
                      </div>
                    </div>
                  )}
                  
                  <div ref={chatEndRef} />
                </div>

                {/* AI Input controls */}
                <div className="p-4 border-t border-inherit bg-black/10 flex gap-2 shrink-0">
                  <input
                    type="text"
                    placeholder={extractedText ? "Ask anything about your document..." : "Upload a PDF first to use AI Workspace"}
                    disabled={!extractedText || aiLoading}
                    value={inputMessage}
                    onChange={e => setInputMessage(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
                    className="flex-1 px-4 py-2.5 rounded-lg border border-inherit bg-black/20 focus:outline-none focus:border-indigo-500 text-xs font-semibold disabled:opacity-40"
                  />
                  <button
                    onClick={() => handleSendMessage()}
                    disabled={!extractedText || aiLoading || !inputMessage.trim()}
                    className="p-2.5 rounded-lg theme-accent-bg text-white shadow-md hover:opacity-90 disabled:opacity-40 shrink-0 flex items-center justify-center"
                  >
                    <Send size={14} />
                  </button>
                </div>
              </div>
            )}

          </section>
        )}
      </main>
    </div>
  );
}
