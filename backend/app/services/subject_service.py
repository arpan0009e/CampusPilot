from bson import ObjectId

from backend.app.database.connection import get_database
from backend.app.models.subject import ScheduleSlot, Subject


async def create_subject(subject_data, user_id: str) -> Subject:
    database = get_database()
    collection = database["subjects"]

    slots = [
        ScheduleSlot(
            day=s.day,
            start_time=s.start_time,
            end_time=s.end_time,
            room=s.room,
        )
        for s in (subject_data.schedule or [])
    ]

    subject = Subject(
        user_id=user_id,
        code=subject_data.code.strip().upper(),
        name=subject_data.name.strip(),
        instructor=subject_data.instructor.strip() if subject_data.instructor else None,
        credits=subject_data.credits,
        attended_classes=subject_data.attended_classes,
        total_classes=max(subject_data.total_classes, subject_data.attended_classes),
        target_attendance=subject_data.target_attendance,
        schedule=slots,
    )

    result = await collection.insert_one(
        subject.model_dump(by_alias=True, exclude_none=True)
    )
    subject.id = str(result.inserted_id)
    return subject


async def get_user_subjects(user_id: str) -> list[Subject]:
    database = get_database()
    collection = database["subjects"]
    cursor = collection.find({"user_id": user_id}).sort("code", 1)

    subjects: list[Subject] = []
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        subjects.append(Subject.model_validate(doc))
    return subjects


async def get_subject(subject_id: str, user_id: str) -> Subject | None:
    if not ObjectId.is_valid(subject_id):
        return None
    database = get_database()
    doc = await database["subjects"].find_one(
        {"_id": ObjectId(subject_id), "user_id": user_id}
    )
    if doc is None:
        return None
    doc["_id"] = str(doc["_id"])
    return Subject.model_validate(doc)


async def update_subject(subject_id: str, user_id: str, subject_data) -> Subject | None:
    if not ObjectId.is_valid(subject_id):
        return None
    database = get_database()
    collection = database["subjects"]

    update_fields = subject_data.model_dump(exclude_unset=True)
    if "code" in update_fields and update_fields["code"]:
        update_fields["code"] = update_fields["code"].strip().upper()
    if "name" in update_fields and update_fields["name"]:
        update_fields["name"] = update_fields["name"].strip()

    if not update_fields:
        return await get_subject(subject_id, user_id)

    result = await collection.update_one(
        {"_id": ObjectId(subject_id), "user_id": user_id},
        {"$set": update_fields},
    )
    if result.matched_count == 0:
        return None
    return await get_subject(subject_id, user_id)


async def delete_subject(subject_id: str, user_id: str) -> bool:
    if not ObjectId.is_valid(subject_id):
        return False
    database = get_database()
    result = await database["subjects"].delete_one(
        {"_id": ObjectId(subject_id), "user_id": user_id}
    )
    return result.deleted_count > 0
