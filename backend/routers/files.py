"""ARYA AI - File uploads, OCR, PDF/DOCX text extraction"""
import io
import base64
from typing import Optional
from fastapi import APIRouter, UploadFile, File, Request, Header, HTTPException
from pypdf import PdfReader
from docx import Document as DocxDocument
from PIL import Image
import pytesseract

from routers.auth import get_current_user

router = APIRouter(prefix="/api/files", tags=["files"])


def _extract_pdf(data: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(data))
        out = []
        for page in reader.pages[:50]:
            out.append(page.extract_text() or "")
        return "\n\n".join(out).strip()
    except Exception as e:
        return f"[PDF parse error: {e}]"


def _extract_docx(data: bytes) -> str:
    try:
        doc = DocxDocument(io.BytesIO(data))
        return "\n".join(p.text for p in doc.paragraphs).strip()
    except Exception as e:
        return f"[DOCX parse error: {e}]"


def _extract_image_ocr(data: bytes) -> str:
    try:
        img = Image.open(io.BytesIO(data))
        text = pytesseract.image_to_string(img)
        return text.strip() or "[No text detected in image]"
    except Exception as e:
        return f"[OCR error: {e}]"


@router.post("/upload")
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(None),
):
    user = await get_current_user(request, authorization)
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 15MB)")

    name = file.filename or "file"
    lower = name.lower()
    ftype = "unknown"
    text = ""
    preview_b64 = None

    if lower.endswith(".pdf"):
        ftype = "pdf"
        text = _extract_pdf(data)
    elif lower.endswith(".docx"):
        ftype = "docx"
        text = _extract_docx(data)
    elif lower.endswith((".png", ".jpg", ".jpeg", ".webp", ".bmp")):
        ftype = "image"
        text = _extract_image_ocr(data)
        preview_b64 = "data:image/" + (lower.rsplit(".", 1)[-1]) + ";base64," + base64.b64encode(data).decode()
    elif lower.endswith((".txt", ".md", ".csv", ".json", ".log")):
        ftype = "text"
        text = data.decode("utf-8", errors="ignore")
    else:
        try:
            text = data.decode("utf-8", errors="ignore")[:5000]
            ftype = "text"
        except Exception:
            raise HTTPException(400, "Unsupported file type")

    return {
        "name": name,
        "type": ftype,
        "size": len(data),
        "content_text": text[:20000],
        "preview": preview_b64,
    }
