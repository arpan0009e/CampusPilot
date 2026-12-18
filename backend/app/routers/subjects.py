from fastapi import APIRouter, Depends, HTTPException, status

from backend.app.models.user import User
from backend.app.schemas.subject import SubjectCreate, SubjectResponse, SubjectUpdate
from backend.app.services.auth_dependency import get_current_user
from backend.app.services.subject_service import (
    create_subject,
    delete_subject,
    get_subject,
    get_user_subjects,
    update_subject,
)

router = APIRouter(
    prefix="/subjects",
    tags=["Subjects"],
)


def _to_subject_response(subject) -> SubjectResponse:
    return SubjectResponse(
        id=subject.id,
        user_id=subject.user_id,
        code=subject.code,
        name=subject.name,
        instructor=subject.instructor,
        credits=subject.credits,
        attended_classes=subject.attended_classes,
        total_classes=subject.total_classes,
        target_attendance=subject.target_attendance,
        schedule=[s.model_dump() for s in (subject.schedule or [])],
    )


@router.post(
    "",
    response_model=SubjectResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_new_subject(
    subject_data: SubjectCreate,
    current_user: User = Depends(get_current_user),
):
    subject = await create_subject(subject_data, current_user.id)
    return _to_subject_response(subject)


@router.get("", response_model=list[SubjectResponse])
async def list_subjects(current_user: User = Depends(get_current_user)):
    subjects = await get_user_subjects(current_user.id)
    return [_to_subject_response(s) for s in subjects]


@router.get("/{subject_id}", response_model=SubjectResponse)
async def get_single_subject(
    subject_id: str,
    current_user: User = Depends(get_current_user),
):
    subject = await get_subject(subject_id, current_user.id)
    if subject is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subject not found",
        )
    return _to_subject_response(subject)


@router.put("/{subject_id}", response_model=SubjectResponse)
async def update_existing_subject(
    subject_id: str,
    subject_data: SubjectUpdate,
    current_user: User = Depends(get_current_user),
):
    subject = await update_subject(subject_id, current_user.id, subject_data)
    if subject is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subject not found",
        )
    return _to_subject_response(subject)


@router.delete("/{subject_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_existing_subject(
    subject_id: str,
    current_user: User = Depends(get_current_user),
):
    deleted = await delete_subject(subject_id, current_user.id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subject not found",
        )
