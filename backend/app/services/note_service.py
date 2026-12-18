import io
from pathlib import Path

from bson import ObjectId
from docx import Document as DocxDocument
from pptx import Presentation
from pypdf import PdfReader

from backend.app.database.connection import get_database
from backend.app.models.note import Note

MAX_NOTE_UPLOAD_BYTES = 10 * 1024 * 1024
TEXT_EXTENSIONS = {".txt", ".md", ".markdown", ".csv", ".json", ".log"}


def extract_text_from_upload(filename: str, raw_bytes: bytes) -> str:
    """Extract plain text from uploaded PDF, DOCX, PPTX, or text study files."""
    if not raw_bytes:
        raise ValueError("Uploaded file is empty.")
    if len(raw_bytes) > MAX_NOTE_UPLOAD_BYTES:
        raise ValueError("File exceeds the 10 MB size limit.")

    ext = Path(filename or "").suffix.lower()

    if ext in TEXT_EXTENSIONS:
        try:
            text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = raw_bytes.decode("latin-1", errors="replace")
        cleaned = text.strip()
        if not cleaned:
            raise ValueError("No readable text found in file.")
        return cleaned

    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(raw_bytes))
        pages = [(page.extract_text() or "").strip() for page in reader.pages]
        cleaned = "\n\n".join(p for p in pages if p)
        if not cleaned:
            raise ValueError("No extractable text found in PDF (scanned image PDFs are not supported).")
        return cleaned

    if ext == ".docx":
        doc = DocxDocument(io.BytesIO(raw_bytes))
        parts = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text and c.text.strip()]
                if cells:
                    parts.append(" | ".join(cells))
        cleaned = "\n\n".join(parts)
        if not cleaned:
            raise ValueError("No text content found in Word document.")
        return cleaned

    if ext == ".pptx":
        prs = Presentation(io.BytesIO(raw_bytes))
        slides_text = []
        for idx, slide in enumerate(prs.slides, start=1):
            items = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    txt = shape.text_frame.text.strip()
                    if txt:
                        items.append(txt)
                elif shape.has_table:
                    for row in shape.table.rows:
                        cells = [c.text.strip() for c in row.cells if c.text and c.text.strip()]
                        if cells:
                            items.append(" | ".join(cells))
            if items:
                slides_text.append(f"Slide {idx}\n" + "\n".join(items))
        cleaned = "\n\n".join(slides_text)
        if not cleaned:
            raise ValueError("No text content found in PowerPoint presentation.")
        return cleaned

    if ext in {".doc", ".ppt"}:
        raise ValueError(f"Legacy {ext} format is not supported. Save the file as {ext}x or .pdf and retry.")

    raise ValueError("Unsupported file type. Upload PDF, Word (.docx), PowerPoint (.pptx), or text files.")


async def create_note(note_data, user_id: str):
    database = get_database()
    notes_collection = database["notes"]

    note = Note(
        user_id=user_id,
        topic=note_data.topic,
        title=note_data.title,
        content=note_data.content,
    )

    result = await notes_collection.insert_one(
        note.model_dump(
            by_alias=True,
            exclude_none=True,
        )
    )

    note.id = str(result.inserted_id)

    return note


async def get_user_notes(user_id: str):
    database = get_database()
    notes_collection = database["notes"]

    cursor = notes_collection.find(
        {"user_id": user_id}
    )

    notes = []

    async for note_data in cursor:
        note_data["_id"] = str(note_data["_id"])
        notes.append(Note.model_validate(note_data))

    return notes


async def get_note(note_id: str, user_id: str):
    if not ObjectId.is_valid(note_id):
        return None

    database = get_database()
    notes_collection = database["notes"]

    note_data = await notes_collection.find_one(
        {
            "_id": ObjectId(note_id),
            "user_id": user_id,
        }
    )

    if note_data is None:
        return None

    note_data["_id"] = str(note_data["_id"])

    return Note.model_validate(note_data)


async def update_note(note_id: str, user_id: str, note_data):
    if not ObjectId.is_valid(note_id):
        return None

    database = get_database()
    notes_collection = database["notes"]

    update_data = note_data.model_dump(
        exclude_unset=True
    )

    if not update_data:
        return await get_note(note_id, user_id)

    result = await notes_collection.update_one(
        {
            "_id": ObjectId(note_id),
            "user_id": user_id,
        },
        {
            "$set": update_data,
        },
    )

    if result.matched_count == 0:
        return None

    return await get_note(note_id, user_id)


async def delete_note(note_id: str, user_id: str):
    if not ObjectId.is_valid(note_id):
        return False

    database = get_database()
    notes_collection = database["notes"]

    result = await notes_collection.delete_one(
        {
            "_id": ObjectId(note_id),
            "user_id": user_id,
        }
    )

    return result.deleted_count > 0