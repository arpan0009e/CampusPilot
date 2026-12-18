import io
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from bson import ObjectId
from docx import Document as DocxDocument
from fastapi.testclient import TestClient
from pptx import Presentation

os.environ.setdefault("MONGODB_URL", "mongodb://localhost:27017")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key")

from backend.app.main import app  # noqa: E402
from backend.app.services.chat_service import chat_service  # noqa: E402


def _matches(doc, query):
    for key, expected in query.items():
        actual = doc.get(key)
        if isinstance(expected, dict):
            if "$ne" in expected and actual == expected["$ne"]:
                return False
        elif actual != expected:
            return False
    return True


class FakeCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, field, direction):
        reverse = direction < 0
        self._docs.sort(key=lambda d: str(d.get(field) or ""), reverse=reverse)
        return self

    def __aiter__(self):
        self._iter = iter(self._docs)
        return self

    async def __anext__(self):
        try:
            return dict(next(self._iter))
        except StopIteration:
            raise StopAsyncIteration


class FakeCollection:
    def __init__(self):
        self.docs = []

    async def create_index(self, *_args, **_kwargs):
        return "ok"

    async def find_one(self, query):
        for doc in self.docs:
            if _matches(doc, query):
                return dict(doc)
        return None

    def find(self, query):
        matched = [dict(d) for d in self.docs if _matches(d, query)]
        return FakeCursor(matched)

    async def insert_one(self, doc):
        stored = dict(doc)
        stored.setdefault("_id", ObjectId())
        self.docs.append(stored)
        return SimpleNamespace(inserted_id=stored["_id"])

    async def update_one(self, query, update):
        for doc in self.docs:
            if _matches(doc, query):
                if "$set" in update:
                    doc.update(update["$set"])
                if "$push" in update:
                    for field, val in update["$push"].items():
                        existing = doc.setdefault(field, [])
                        if isinstance(val, dict) and "$each" in val:
                            existing.extend(val["$each"])
                        else:
                            existing.append(val)
                return SimpleNamespace(matched_count=1)
        return SimpleNamespace(matched_count=0)

    async def delete_one(self, query):
        for idx, doc in enumerate(self.docs):
            if _matches(doc, query):
                self.docs.pop(idx)
                return SimpleNamespace(deleted_count=1)
        return SimpleNamespace(deleted_count=0)


class FakeDatabase:
    def __init__(self):
        self._collections = {}

    def __getitem__(self, name):
        return self._collections.setdefault(name, FakeCollection())


class CampusPilotAPITests(unittest.TestCase):
    def setUp(self):
        self.fake_db = FakeDatabase()
        self.patches = [
            patch("backend.app.database.connection.get_database", return_value=self.fake_db),
            patch("backend.app.services.auth_dependency.get_database", return_value=self.fake_db),
            patch("backend.app.services.auth_service.get_database", return_value=self.fake_db),
            patch("backend.app.services.task_service.get_database", return_value=self.fake_db),
            patch("backend.app.services.note_service.get_database", return_value=self.fake_db),
            patch("backend.app.services.reminder_service.get_database", return_value=self.fake_db),
            patch("backend.app.services.subject_service.get_database", return_value=self.fake_db),
            patch("backend.app.services.chat_service.get_database", return_value=self.fake_db),
            patch("backend.app.main.check_database_connection", new=AsyncMock(return_value=True)),
        ]
        for p in self.patches:
            p.start()
        self.client = TestClient(app)

    def tearDown(self):
        for p in self.patches:
            p.stop()

    def _register_and_login(self, email="alex@university.edu", password="password123"):
        reg = self.client.post(
            "/auth/register",
            json={
                "name": "Alex Johnson",
                "email": email,
                "password": password,
                "department": "Computer Science",
                "semester": "5th",
            },
        )
        self.assertEqual(reg.status_code, 201)
        login = self.client.post("/auth/login", json={"email": email, "password": password})
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def test_health_endpoint(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["status"], "ok")

    def test_auth_profile_and_password_change(self):
        headers = self._register_and_login()

        me = self.client.get("/auth/me", headers=headers)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["department"], "Computer Science")

        updated = self.client.put(
            "/auth/profile",
            headers=headers,
            json={"name": "Alex J.", "semester": "6th"},
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["name"], "Alex J.")
        self.assertEqual(updated.json()["semester"], "6th")

        pwd_res = self.client.put(
            "/auth/change-password",
            headers=headers,
            json={"current_password": "password123", "new_password": "newpassword456"},
        )
        self.assertEqual(pwd_res.status_code, 200)

        new_login = self.client.post(
            "/auth/login",
            json={"email": "alex@university.edu", "password": "newpassword456"},
        )
        self.assertEqual(new_login.status_code, 200)

    def test_tasks_crud_with_subtasks_and_isolation(self):
        headers_a = self._register_and_login("a@uni.edu")
        headers_b = self._register_and_login("b@uni.edu")

        created = self.client.post(
            "/tasks",
            headers=headers_a,
            json={
                "title": "DBMS Project",
                "priority": "high",
                "status": "pending",
                "subtasks": [{"title": "Design schema", "completed": False, "estimated_minutes": 30}],
            },
        )
        self.assertEqual(created.status_code, 201)
        task_id = created.json()["id"]
        self.assertEqual(len(created.json()["subtasks"]), 1)

        forbidden = self.client.get(f"/tasks/{task_id}", headers=headers_b)
        self.assertEqual(forbidden.status_code, 404)

        updated = self.client.put(
            f"/tasks/{task_id}",
            headers=headers_a,
            json={"status": "completed"},
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["status"], "completed")

        deleted = self.client.delete(f"/tasks/{task_id}", headers=headers_a)
        self.assertEqual(deleted.status_code, 204)

    def test_notes_and_reminders_crud(self):
        headers = self._register_and_login("notes@uni.edu")

        note = self.client.post(
            "/notes",
            headers=headers,
            json={"topic": "OS", "title": "Semaphores", "content": "Wait and signal primitives."},
        )
        self.assertEqual(note.status_code, 201)
        self.assertEqual(note.json()["topic"], "OS")

        reminder = self.client.post(
            "/reminders",
            headers=headers,
            json={"title": "Lab Quiz", "reminder_time": "2026-12-20T10:00:00"},
        )
        self.assertEqual(reminder.status_code, 201)
        rem_id = reminder.json()["id"]

        done = self.client.put(
            f"/reminders/{rem_id}",
            headers=headers,
            json={"is_completed": True},
        )
        self.assertEqual(done.status_code, 200)
        self.assertTrue(done.json()["is_completed"])

    def test_chat_sessions_and_ai_endpoints_fallback(self):
        headers = self._register_and_login("ai@uni.edu")

        with patch.object(chat_service, "is_configured", return_value=False):
            msg = self.client.post(
                "/chat/message",
                headers=headers,
                json={"message": "What should I prioritize today?"},
            )
            self.assertEqual(msg.status_code, 200)
            session_id = msg.json()["session_id"]
            self.assertIsNotNone(session_id)

            sessions = self.client.get("/chat/sessions", headers=headers)
            self.assertEqual(sessions.status_code, 200)
            self.assertEqual(len(sessions.json()), 1)

            breakdown = self.client.post(
                "/chat/task-suggestions",
                headers=headers,
                json={"title": "OS Assignment"},
            )
            self.assertEqual(breakdown.status_code, 200)
            self.assertGreater(len(breakdown.json()["subtasks"]), 0)

            summary = self.client.post(
                "/chat/summarize-note",
                headers=headers,
                json={"content": "Operating systems manage CPU scheduling and memory allocation."},
            )
            self.assertEqual(summary.status_code, 200)

            cards = self.client.post(
                "/chat/flashcards",
                headers=headers,
                json={"content": "Semaphores use atomic wait and signal operations for synchronization."},
            )
            self.assertEqual(cards.status_code, 200)
            self.assertEqual(len(cards.json()["flashcards"]), 5)

            quiz = self.client.post(
                "/chat/quiz",
                headers=headers,
                json={"content": "Deadlock requires mutual exclusion, hold and wait, no preemption, circular wait."},
            )
            self.assertEqual(quiz.status_code, 200)
            self.assertEqual(len(quiz.json()["questions"]), 3)

            stream = self.client.post(
                "/chat/stream",
                headers=headers,
                json={"message": "What should I focus on?"},
            )
            self.assertEqual(stream.status_code, 200)
            self.assertIn('"type": "done"', stream.text)

    def test_subjects_and_note_study_persistence(self):
        headers = self._register_and_login("subjects@uni.edu")

        sub = self.client.post(
            "/subjects",
            headers=headers,
            json={
                "code": "cs301",
                "name": "Operating Systems",
                "attended_classes": 9,
                "total_classes": 10,
                "target_attendance": 75,
                "schedule": [
                    {"day": "Mon", "start_time": "09:00", "end_time": "10:00", "room": "LH-1"}
                ],
            },
        )
        self.assertEqual(sub.status_code, 201)
        self.assertEqual(sub.json()["code"], "CS301")
        sub_id = sub.json()["id"]

        updated_sub = self.client.put(
            f"/subjects/{sub_id}",
            headers=headers,
            json={"attended_classes": 10, "total_classes": 11},
        )
        self.assertEqual(updated_sub.status_code, 200)
        self.assertEqual(updated_sub.json()["attended_classes"], 10)

        note = self.client.post(
            "/notes",
            headers=headers,
            json={"topic": "CS301", "title": "Scheduling", "content": "FCFS and Round Robin details."},
        )
        self.assertEqual(note.status_code, 201)
        note_id = note.json()["id"]

        saved = self.client.put(
            f"/notes/{note_id}",
            headers=headers,
            json={
                "saved_summary": {"summary": "Short summary", "key_takeaways": ["FCFS"]},
                "saved_flashcards": [{"id": 1, "front_question": "Q", "back_answer": "A", "confidence": "easy"}],
            },
        )
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.json()["saved_summary"]["summary"], "Short summary")
        self.assertEqual(saved.json()["saved_flashcards"][0]["confidence"], "easy")

    def test_note_document_text_extraction(self):
        headers = self._register_and_login("upload@uni.edu")

        # 1. Word (.docx)
        docx_buf = io.BytesIO()
        doc = DocxDocument()
        doc.add_paragraph("Database Indexing Basics")
        doc.add_paragraph("B+ Trees keep data sorted for range queries.")
        doc.save(docx_buf)
        docx_res = self.client.post(
            "/notes/extract-text",
            headers=headers,
            files={"file": ("db_notes.docx", docx_buf.getvalue(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        )
        self.assertEqual(docx_res.status_code, 200)
        self.assertEqual(docx_res.json()["suggested_title"], "db_notes")
        self.assertIn("B+ Trees", docx_res.json()["content"])

        # 2. PowerPoint (.pptx)
        pptx_buf = io.BytesIO()
        prs = Presentation()
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = "Process Synchronization"
        slide.placeholders[1].text = "Semaphores and Mutexes"
        prs.save(pptx_buf)
        pptx_res = self.client.post(
            "/notes/extract-text",
            headers=headers,
            files={"file": ("os_slides.pptx", pptx_buf.getvalue(), "application/vnd.openxmlformats-officedocument.presentationml.presentation")},
        )
        self.assertEqual(pptx_res.status_code, 200)
        self.assertIn("Slide 1", pptx_res.json()["content"])
        self.assertIn("Semaphores and Mutexes", pptx_res.json()["content"])

        # 3. Unsupported legacy .doc
        bad_res = self.client.post(
            "/notes/extract-text",
            headers=headers,
            files={"file": ("old.doc", b"binary", "application/msword")},
        )
        self.assertEqual(bad_res.status_code, 400)


if __name__ == "__main__":
    unittest.main()
