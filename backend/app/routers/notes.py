from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from backend.app.models.user import User
from backend.app.schemas.note import (
    NoteCreate,
    NoteResponse,
    NoteUpdate,
)
from backend.app.services.auth_dependency import get_current_user
from backend.app.services.note_service import (
    create_note,
    delete_note,
    extract_text_from_upload,
    get_note,
    get_user_notes,
    update_note,
)


router = APIRouter(
    prefix="/notes",
    tags=["Notes"],
)


def _to_note_response(note) -> NoteResponse:
    return NoteResponse(
        id=note.id,
        user_id=note.user_id,
        topic=note.topic,
        title=note.title,
        content=note.content,
        saved_summary=note.saved_summary,
        saved_flashcards=note.saved_flashcards or [],
    )


@router.post(
    "",
    response_model=NoteResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_new_note(
    note_data: NoteCreate,
    current_user: User = Depends(get_current_user),
):
    note = await create_note(
        note_data,
        current_user.id,
    )

    return _to_note_response(note)


@router.get(
    "",
    response_model=list[NoteResponse],
)
async def get_notes(
    current_user: User = Depends(get_current_user),
):
    notes = await get_user_notes(current_user.id)

    return [_to_note_response(note) for note in notes]


@router.get(
    "/{note_id}",
    response_model=NoteResponse,
)
async def get_single_note(
    note_id: str,
    current_user: User = Depends(get_current_user),
):
    note = await get_note(
        note_id,
        current_user.id,
    )

    if note is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note not found",
        )

    return _to_note_response(note)


@router.put(
    "/{note_id}",
    response_model=NoteResponse,
)
async def update_existing_note(
    note_id: str,
    note_data: NoteUpdate,
    current_user: User = Depends(get_current_user),
):
    note = await update_note(
        note_id,
        current_user.id,
        note_data,
    )

    if note is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note not found",
        )

    return _to_note_response(note)


@router.delete(
    "/{note_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_existing_note(
    note_id: str,
    current_user: User = Depends(get_current_user),
):
    deleted = await delete_note(
        note_id,
        current_user.id,
    )

    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note not found",
        )


@router.post("/extract-text")
async def extract_note_text_from_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    raw_bytes = await file.read()
    try:
        content = extract_text_from_upload(file.filename or "upload.txt", raw_bytes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not parse the uploaded file. Please ensure it is a valid document.",
        )

    return {
        "filename": file.filename,
        "suggested_title": Path(file.filename or "Imported Note").stem,
        "content": content,
    }