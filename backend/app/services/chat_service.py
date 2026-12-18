"""
Chat and AI Academic Assistant Service
Author: Ankita (AI Integration)
Integrates Google Gemini API for CampusPilot
"""

import asyncio
import json
import logging
import re
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx
from bson import ObjectId
from google import genai
from google.genai import types

from backend.app.config import settings
from backend.app.database.connection import get_database
from backend.app.schemas.chat import (
    AcademicDoubtRequest,
    AcademicDoubtResponse,
    ChatMessage,
    ChatRequest,
    ChatResponse,
    ChatSession,
)
from backend.app.schemas.note import (
    NoteAIFlashcardsRequest,
    NoteAIFlashcardsResponse,
    NoteAIQuizRequest,
    NoteAIQuizResponse,
    NoteAISummarizeRequest,
    NoteAISummarizeResponse,
    QuizQuestion,
    StudyFlashcard,
)
from backend.app.schemas.task import (
    SubtaskSuggestion,
    TaskAIBreakdownRequest,
    TaskAIBreakdownResponse,
    TaskAISuggestionRequest,
    TaskAISuggestionResponse,
    TaskPriority,
)

logger = logging.getLogger(__name__)

CAMPUSPILOT_SYSTEM_INSTRUCTION = """
You are CampusPilot, a crisp, practical, and academically rigorous AI assistant for college students.

Response Style:
1. Lead directly with the answer or action plan. Skip filler greetings ("Hello and welcome!", "Great question!").
2. Match response length to the question: keep simple questions concise (3-6 lines) and reserve structured multi-step breakdowns for complex topics or study plans.
3. Use clean Markdown: short headings (## or ###), bullet lists, numbered steps, and fenced code blocks where useful. Avoid decorative horizontal rules (---).
4. Ground scheduling or prioritization advice in the student's provided context (pending tasks, deadlines, department, semester) whenever present.
5. When explaining an academic concept, give: (a) a one-sentence plain intuition, (b) the precise definition or mechanism, and (c) one concrete example.
6. If asked non-academic questions, briefly redirect back to coursework and study productivity.
7. Never use emojis anywhere in your responses.
"""

_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]+")


def _clean_ai_text(text: str) -> str:
    """Remove stray emojis and excessive blank lines from model output."""
    cleaned = _EMOJI_RE.sub("", text or "")
    return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


class ChatService:
    """Service encapsulating all Gemini AI capabilities for CampusPilot."""

    def __init__(self):
        self.api_key = settings.gemini_api_key
        self.model_name = settings.gemini_model
        self.fallback_model = settings.gemini_fallback_model
        self._client: Optional[genai.Client] = None
        self._primary_cooldown_until: float = 0.0

    def _get_client(self) -> Optional[genai.Client]:
        """Lazy initialization of the Google GenAI client with fast fail options."""
        if self._client is None and self.api_key:
            try:
                self._client = genai.Client(
                    api_key=self.api_key,
                    http_options=types.HttpOptions(
                        timeout=max(settings.gemini_timeout_ms, 10000),
                        retry_options=types.HttpRetryOptions(attempts=1),
                    ),
                )
            except Exception as e:
                logger.error(f"Failed to initialize Gemini Client: {e}")
                return None
        return self._client

    def _active_models(self) -> list[str]:
        """Return ordered model candidates, skipping primary temporarily if overloaded."""
        now = time.monotonic()
        candidates: list[str] = []
        if now >= self._primary_cooldown_until:
            candidates.append(self.model_name)
        if self.fallback_model and self.fallback_model not in candidates:
            candidates.append(self.fallback_model)
        if not candidates:
            candidates.append(self.model_name)
        return candidates

    def _is_transient_overload(self, exc: Exception) -> bool:
        if isinstance(exc, (TimeoutError, asyncio.TimeoutError, httpx.TimeoutException, httpx.TransportError)):
            return True
        msg = str(exc).lower()
        return any(
            code in msg
            for code in (
                "503",
                "504",
                "429",
                "unavailable",
                "deadline_exceeded",
                "resource_exhausted",
                "timed out",
                "timeout",
            )
        )

    def _mark_primary_overloaded(self, model_used: str, exc: Exception) -> None:
        if model_used == self.model_name and self._is_transient_overload(exc):
            self._primary_cooldown_until = time.monotonic() + 120.0
            logger.warning(
                "Primary Gemini model %s returned %s; cooling down for 120s and using %s.",
                self.model_name,
                type(exc).__name__,
                self.fallback_model,
            )

    def is_configured(self) -> bool:
        """Check whether the Gemini API key is configured."""
        return bool(self.api_key and self.api_key.strip() and self.api_key != "your_gemini_api_key_here")

    def _friendly_error_message(self, exc: Exception, action_label: str) -> str:
        """Map Gemini client errors to clear, safe student-facing messages."""
        if isinstance(exc, (TimeoutError, asyncio.TimeoutError, httpx.TimeoutException)) or "timed out" in str(exc).lower():
            return (
                "CampusPilot AI took too long to respond due to high demand. "
                "Please try again."
            )
        error_message = str(exc)
        if "503" in error_message or "UNAVAILABLE" in error_message:
            return (
                "CampusPilot AI is temporarily unavailable because the Gemini "
                "service is experiencing high demand. Please try again shortly."
            )
        if "429" in error_message or "RESOURCE_EXHAUSTED" in error_message:
            return (
                "CampusPilot AI has temporarily reached its Gemini usage limit. "
                "Please try again later."
            )
        if "401" in error_message or "403" in error_message or "API_KEY_INVALID" in error_message:
            return (
                "CampusPilot AI is not properly configured. "
                "Please check the Gemini API configuration."
            )
        return (
            f"CampusPilot AI encountered a temporary problem while {action_label}. "
            "Please try again."
        )

    async def _generate_content_with_fallback(
        self,
        client: genai.Client,
        contents: Any,
        config: types.GenerateContentConfig,
    ):
        """Call Gemini asynchronously, falling back immediately on slow or overloaded primary."""
        last_exc: Optional[Exception] = None
        candidates = self._active_models()
        for idx, model_name in enumerate(candidates):
            has_fallback = idx < len(candidates) - 1
            try:
                coro = client.aio.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=config,
                )
                if has_fallback:
                    return await asyncio.wait_for(
                        coro,
                        timeout=settings.gemini_primary_failover_seconds,
                    )
                return await coro
            except Exception as exc:
                last_exc = exc
                self._mark_primary_overloaded(model_name, exc)
                if not self._is_transient_overload(exc):
                    raise
        raise last_exc

    async def _generate_json(
        self,
        client: genai.Client,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: float = 0.3,
    ) -> Dict[str, Any]:
        """Execute an async Gemini JSON generation request and parse the response."""
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temperature,
            response_mime_type="application/json",
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        )
        response = await self._generate_content_with_fallback(client, prompt, config)
        return json.loads(response.text)

    # =========================================================================
    # Chat Session Persistence (MongoDB)
    # =========================================================================

    async def _persist_exchange(
        self,
        user_id: Optional[str],
        session_id: Optional[str],
        user_text: str,
        assistant_text: str,
    ) -> Optional[str]:
        """Append a user/assistant exchange to a stored ChatSession."""
        if not user_id:
            return session_id

        try:
            db = get_database()
            collection = db["chat_sessions"]
            now = datetime.now(timezone.utc)
            new_messages = [
                ChatMessage(role="user", content=user_text, timestamp=now).model_dump(),
                ChatMessage(role="assistant", content=assistant_text, timestamp=now).model_dump(),
            ]

            if session_id and ObjectId.is_valid(session_id):
                result = await collection.update_one(
                    {"_id": ObjectId(session_id), "user_id": user_id},
                    {
                        "$push": {"messages": {"$each": new_messages}},
                        "$set": {"updated_at": now},
                    },
                )
                if result.matched_count > 0:
                    return session_id

            title = user_text.strip()[:60] or "New Conversation"
            doc = {
                "user_id": user_id,
                "title": title,
                "messages": new_messages,
                "created_at": now,
                "updated_at": now,
            }
            inserted = await collection.insert_one(doc)
            return str(inserted.inserted_id)
        except Exception as exc:
            logger.warning("Could not persist chat session: %s", exc)
            return session_id

    async def list_sessions(self, user_id: str) -> List[ChatSession]:
        """List stored chat sessions for a user, newest first."""
        db = get_database()
        cursor = db["chat_sessions"].find({"user_id": user_id}).sort("updated_at", -1)
        sessions: List[ChatSession] = []
        async for doc in cursor:
            doc["id"] = str(doc.pop("_id"))
            sessions.append(ChatSession.model_validate(doc))
        return sessions

    async def get_session(self, session_id: str, user_id: str) -> Optional[ChatSession]:
        """Fetch a single chat session owned by the user."""
        if not ObjectId.is_valid(session_id):
            return None
        db = get_database()
        doc = await db["chat_sessions"].find_one(
            {"_id": ObjectId(session_id), "user_id": user_id}
        )
        if doc is None:
            return None
        doc["id"] = str(doc.pop("_id"))
        return ChatSession.model_validate(doc)

    async def delete_session(self, session_id: str, user_id: str) -> bool:
        """Delete a chat session owned by the user."""
        if not ObjectId.is_valid(session_id):
            return False
        db = get_database()
        result = await db["chat_sessions"].delete_one(
            {"_id": ObjectId(session_id), "user_id": user_id}
        )
        return result.deleted_count > 0

    # =========================================================================
    # 1. Main Conversational Chat Assistant ("Ask CampusPilot")
    # =========================================================================

    def _build_chat_contents(self, request: ChatRequest) -> list[types.Content]:
        """Build sanitized alternating Gemini Content list from request history and context."""
        contents: list[types.Content] = []
        context_prefix = ""
        if request.context:
            context_prefix = f"[Student Context & Dashboard Data: {request.context}]\n\n"

        if request.history:
            for msg in request.history[-8:]:
                text = (msg.content or "").strip()
                if not text:
                    continue
                role = "user" if msg.role == "user" else "model"
                # Gemini requires alternating user/model turns starting with user
                if not contents and role != "user":
                    continue
                if contents and contents[-1].role == role:
                    contents[-1].parts.append(types.Part.from_text(text=text))
                else:
                    contents.append(
                        types.Content(
                            role=role,
                            parts=[types.Part.from_text(text=text)],
                        )
                    )

        user_prompt = f"{context_prefix}{request.message}"
        if contents and contents[-1].role == "user":
            contents[-1].parts.append(types.Part.from_text(text=user_prompt))
        else:
            contents.append(
                types.Content(
                    role="user",
                    parts=[types.Part.from_text(text=user_prompt)],
                )
            )
        return contents

    async def generate_chat_response(
        self,
        request: ChatRequest,
        user_id: Optional[str] = None,
    ) -> ChatResponse:
        """Generate a contextual conversational response for the student."""
        client = self._get_client()

        # Offline / Unconfigured fallback for smooth local testing
        if not client or not self.is_configured():
            mock_res = self._mock_chat_response(request)
            saved_session_id = await self._persist_exchange(
                user_id, request.session_id, request.message, mock_res.response
            )
            mock_res.session_id = saved_session_id
            return mock_res

        try:
            contents = self._build_chat_contents(request)
            config = types.GenerateContentConfig(
                system_instruction=CAMPUSPILOT_SYSTEM_INSTRUCTION,
                temperature=0.7,
                max_output_tokens=1200,
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            )

            response = await self._generate_content_with_fallback(client, contents, config)

            response_text = _clean_ai_text(response.text or "") or "I'm here to help. Could you clarify your question?"
            followups = self._extract_or_generate_followups(request.message, response_text)
            saved_session_id = await self._persist_exchange(
                user_id, request.session_id, request.message, response_text
            )

            return ChatResponse(
                response=response_text,
                session_id=saved_session_id,
                timestamp=datetime.now(timezone.utc),
                suggested_followups=followups,
            )

        except Exception as e:
            logger.error(f"Error in Gemini chat: {e}", exc_info=True)
            response_message = self._friendly_error_message(e, "processing your request")

            return ChatResponse(
                response=response_message,
                session_id=request.session_id,
                timestamp=datetime.now(timezone.utc),
                suggested_followups=[
                    "How do I manage my study schedule?",
                    "Can you explain database indexing?",
                ],
            )

    async def stream_chat_response(
        self,
        request: ChatRequest,
        user_id: Optional[str] = None,
    ):
        """Yield Server-Sent Events (SSE) chunks while generating a chat response."""
        client = self._get_client()

        if not client or not self.is_configured():
            mock_res = self._mock_chat_response(request)
            words = mock_res.response.split(" ")
            for idx, word in enumerate(words):
                token = word if idx == 0 else f" {word}"
                yield f"data: {json.dumps({'type': 'chunk', 'text': token})}\n\n"
            saved_session_id = await self._persist_exchange(
                user_id, request.session_id, request.message, mock_res.response
            )
            yield f"data: {json.dumps({'type': 'done', 'session_id': saved_session_id, 'suggested_followups': mock_res.suggested_followups})}\n\n"
            return

        full_parts: list[str] = []
        try:
            contents = self._build_chat_contents(request)
            config = types.GenerateContentConfig(
                system_instruction=CAMPUSPILOT_SYSTEM_INSTRUCTION,
                temperature=0.7,
                max_output_tokens=1200,
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            )

            last_exc: Optional[Exception] = None
            candidates = self._active_models()
            for idx, model_name in enumerate(candidates):
                has_fallback = idx < len(candidates) - 1
                try:
                    stream_coro = client.aio.models.generate_content_stream(
                        model=model_name,
                        contents=contents,
                        config=config,
                    )
                    if has_fallback:
                        stream = await asyncio.wait_for(
                            stream_coro,
                            timeout=settings.gemini_primary_failover_seconds,
                        )
                    else:
                        stream = await stream_coro
                    async for chunk in stream:
                        piece = getattr(chunk, "text", None)
                        if piece:
                            clean_piece = _EMOJI_RE.sub("", piece)
                            if clean_piece:
                                full_parts.append(clean_piece)
                                yield f"data: {json.dumps({'type': 'chunk', 'text': clean_piece})}\n\n"
                    last_exc = None
                    break
                except Exception as exc:
                    last_exc = exc
                    self._mark_primary_overloaded(model_name, exc)
                    if full_parts or not self._is_transient_overload(exc):
                        raise

            if last_exc is not None:
                raise last_exc

            response_text = _clean_ai_text("".join(full_parts)) or "I'm here to help. Could you clarify your question?"
            followups = self._extract_or_generate_followups(request.message, response_text)
            saved_session_id = await self._persist_exchange(
                user_id, request.session_id, request.message, response_text
            )
            yield f"data: {json.dumps({'type': 'done', 'session_id': saved_session_id, 'suggested_followups': followups})}\n\n"
        except Exception as exc:
            logger.error(f"Error in streaming Gemini chat: {exc}", exc_info=True)
            err_text = self._friendly_error_message(exc, "processing your request")
            yield f"data: {json.dumps({'type': 'chunk', 'text': err_text})}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'session_id': request.session_id, 'suggested_followups': []})}\n\n"

    # =========================================================================
    # 2. AI Task Suggestions & Breakdown
    # =========================================================================

    async def suggest_task_breakdown(self, request: TaskAISuggestionRequest) -> TaskAISuggestionResponse:
        """Break down a student assignment into actionable steps with priority & time estimates."""
        client = self._get_client()

        if not client or not self.is_configured():
            return self._mock_task_suggestions(request)

        prompt = f"""
Analyze this academic assignment and return a valid JSON object (no emojis).
Make subtasks concrete and specific to the subject and title, with realistic estimated_minutes that sum to estimated_total_minutes.
Task Title: "{request.title}"
Description: "{request.description or 'None provided'}"
Subject: "{request.subject or 'General'}"
Due Date: "{request.due_date.isoformat() if request.due_date else 'Not specified'}"
Available Daily Hours: {request.available_hours_per_day}

Return JSON with exactly this structure:
{{
  "suggested_priority": "high" | "medium" | "low",
  "priority_reason": "concise 1-sentence reason",
  "estimated_total_minutes": integer,
  "subtasks": [
    {{
      "title": "actionable verb-first step",
      "description": "brief instruction",
      "estimated_minutes": integer,
      "order": integer
    }}
  ],
  "study_tips": ["concise tip 1", "concise tip 2"],
  "pitfalls_to_avoid": ["pitfall 1", "pitfall 2"]
}}
"""
        try:
            data = await self._generate_json(
                client,
                prompt,
                system_instruction="You are an expert academic planner. You output strictly valid JSON.",
                temperature=0.3,
            )

            # Map priority
            p_val = data.get("suggested_priority", "medium").lower()
            priority = TaskPriority.HIGH if "high" in p_val else (TaskPriority.LOW if "low" in p_val else TaskPriority.MEDIUM)

            subtasks = [
                SubtaskSuggestion(
                    title=st.get("title", f"Step {i+1}"),
                    description=st.get("description", ""),
                    estimated_minutes=int(st.get("estimated_minutes", 30)),
                    order=int(st.get("order", i+1)),
                )
                for i, st in enumerate(data.get("subtasks", []))
            ]

            return TaskAISuggestionResponse(
                suggested_priority=priority,
                priority_reason=data.get("priority_reason", "Recommended based on coursework scope."),
                estimated_total_minutes=int(data.get("estimated_total_minutes", 120)),
                subtasks=subtasks or self._default_subtasks(request.title),
                study_tips=data.get("study_tips", ["Start with the hardest concept first.", "Review notes before writing."]),
                pitfalls_to_avoid=data.get("pitfalls_to_avoid", ["Procrastinating until the deadline night."]),
            )
        except Exception as e:
            logger.error(f"Error in task suggestions: {e}")
            return self._mock_task_suggestions(request)

    async def quick_task_breakdown(self, request: TaskAIBreakdownRequest) -> TaskAIBreakdownResponse:
        """Quick milestone breakdown for an assignment."""
        suggestion_req = TaskAISuggestionRequest(
            title=request.title,
            description=request.description
        )
        res = await self.suggest_task_breakdown(suggestion_req)
        steps = res.subtasks[:request.target_steps] if request.target_steps else res.subtasks
        return TaskAIBreakdownResponse(
            task_title=request.title,
            steps=steps,
            recommended_break_strategy="25 min focused study + 5 min break (Pomodoro)"
        )

    # =========================================================================
    # 3. AI Note Summarization & Key Takeaways
    # =========================================================================

    async def summarize_note(self, request: NoteAISummarizeRequest) -> NoteAISummarizeResponse:
        """Generate structured summaries, exam highlights, and tags for student notes."""
        client = self._get_client()

        if not client or not self.is_configured():
            return self._mock_note_summary(request)

        prompt = f"""
Analyze and summarize the following student study notes into strict JSON (no emojis).
Ground every point strictly in the provided notes without generic filler.
Note Title: "{request.title or 'Untitled Note'}"
Subject: "{request.subject or 'General'}"
Summary Length: "{request.summary_length}"
Format Preference: "{request.format_type}"

Notes Content:
\"\"\"
{request.content}
\"\"\"

Return strictly valid JSON with this schema:
{{
  "summary": "Clear, dense summary matching the requested length and format",
  "key_takeaways": ["Specific point 1", "Specific point 2", "Specific point 3", "Specific point 4"],
  "high_yield_exam_points": ["Exam-testable concept or formula 1", "Exam-testable concept or formula 2"],
  "suggested_tags": ["tag1", "tag2", "tag3"],
  "suggested_title": "Refined concise title"
}}
"""
        try:
            data = await self._generate_json(
                client,
                prompt,
                system_instruction="You are an expert academic tutor summarizing lecture and textbook material. Output strict JSON only.",
                temperature=0.3,
            )

            return NoteAISummarizeResponse(
                summary=data.get("summary", "Summary of the provided notes."),
                key_takeaways=data.get("key_takeaways", []),
                high_yield_exam_points=data.get("high_yield_exam_points", []),
                suggested_tags=data.get("suggested_tags", ["study-notes"]),
                suggested_title=data.get("suggested_title", request.title or "Study Notes Summary"),
            )
        except Exception as e:
            logger.error(f"Error in note summarization: {e}")
            return self._mock_note_summary(request)

    # =========================================================================
    # 4. Note Flashcards & Self-Test Quiz Generation
    # =========================================================================

    async def generate_flashcards(self, request: NoteAIFlashcardsRequest) -> NoteAIFlashcardsResponse:
        """Create Q&A active recall flashcards from notes."""
        client = self._get_client()

        if not client or not self.is_configured():
            return self._mock_flashcards(request)

        prompt = f"""
Generate {request.card_count} active-recall study flashcards from these notes (no emojis).
Test core mechanisms, comparisons, formulas, or edge cases—not trivial phrasing. Keep answers crisp (1-3 sentences).
Return strictly valid JSON:
{{
  "note_topic": "Topic Name",
  "flashcards": [
    {{
      "id": 1,
      "front_question": "Focused recall question",
      "back_answer": "Direct, accurate answer",
      "concept": "Concept name"
    }}
  ]
}}

Content:
\"\"\"
{request.content}
\"\"\"
"""
        try:
            data = await self._generate_json(client, prompt, temperature=0.3)
            cards = [
                StudyFlashcard(
                    id=item.get("id", i + 1),
                    front_question=item.get("front_question", ""),
                    back_answer=item.get("back_answer", ""),
                    concept=item.get("concept", None),
                )
                for i, item in enumerate(data.get("flashcards", []))
            ]
            return NoteAIFlashcardsResponse(
                note_topic=data.get("note_topic", "Study Review"),
                flashcards=cards,
            )
        except Exception as e:
            logger.error(f"Error generating flashcards: {e}")
            return self._mock_flashcards(request)

    async def generate_quiz(self, request: NoteAIQuizRequest) -> NoteAIQuizResponse:
        """Generate multiple choice questions with explanations from student notes."""
        client = self._get_client()

        if not client or not self.is_configured():
            return self._mock_quiz(request)

        prompt = f"""
Generate {request.question_count} multiple-choice quiz questions (4 plausible options each) from these notes (no emojis).
Vary correct_option_index across 0, 1, 2, and 3 rather than placing every answer at index 0.
Return strictly valid JSON:
{{
  "note_topic": "Topic Name",
  "questions": [
    {{
      "id": 1,
      "question": "Conceptual or application question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correct_option_index": 2,
      "explanation": "Concise 1-2 sentence explanation of why this option is correct"
    }}
  ]
}}

Content:
\"\"\"
{request.content}
\"\"\"
"""
        try:
            data = await self._generate_json(client, prompt, temperature=0.3)
            questions = [
                QuizQuestion(
                    id=q.get("id", i + 1),
                    question=q.get("question", ""),
                    options=q.get("options", []),
                    correct_option_index=int(q.get("correct_option_index", 0)),
                    explanation=q.get("explanation", ""),
                )
                for i, q in enumerate(data.get("questions", []))
            ]
            return NoteAIQuizResponse(
                note_topic=data.get("note_topic", "Quiz Assessment"),
                questions=questions,
            )
        except Exception as e:
            logger.error(f"Error generating quiz: {e}")
            return self._mock_quiz(request)

    # =========================================================================
    # 5. Academic Doubt Clearing
    # =========================================================================

    async def answer_academic_doubt(self, request: AcademicDoubtRequest) -> AcademicDoubtResponse:
        """Provide detailed, structured explanation for a student doubt."""
        client = self._get_client()

        if not client or not self.is_configured():
            return AcademicDoubtResponse(
                explanation=f"Here is an explanation of '{request.question}' in {request.subject}: This concept deals with fundamental principles of the subject.",
                key_concepts=["Core Principle", "Standard Workflow", "Key Formulas/Definitions"],
                examples=["Standard application example", "Edge case demonstration"],
                recommended_study_steps=["Read the textbook chapter", "Solve 3 practice problems", "Review flashcards"],
            )

        prompt = f"""
You are an academic tutor. Explain the student question clearly for the requested difficulty level ({request.difficulty_level}) without emojis or markdown headings.
Subject: {request.subject} (Topic: {request.topic or 'General'})
Question: "{request.question}"

Return strictly valid JSON:
{{
  "explanation": "Clear explanation with intuition, core definition, and reasoning (plain paragraphs)",
  "key_concepts": ["concept 1", "concept 2", "concept 3"],
  "examples": ["concrete example 1", "concrete example 2"],
  "recommended_study_steps": ["actionable step 1", "actionable step 2", "actionable step 3"]
}}
"""
        try:
            data = await self._generate_json(client, prompt, temperature=0.4)
            return AcademicDoubtResponse(
                explanation=data.get("explanation", ""),
                key_concepts=data.get("key_concepts", []),
                examples=data.get("examples", []),
                recommended_study_steps=data.get("recommended_study_steps", []),
            )
        except Exception as e:
            logger.error(f"Error answering academic doubt: {e}", exc_info=True)
            explanation = self._friendly_error_message(e, "processing your academic doubt")

            return AcademicDoubtResponse(
                explanation=explanation,
                key_concepts=[],
                examples=[],
                recommended_study_steps=[],
            )

    # =========================================================================
    # Fallback / Mock Methods (Useful for dev without API key)
    # =========================================================================

    def _mock_chat_response(self, request: ChatRequest) -> ChatResponse:
        """Fallback response when Gemini API key is not configured."""
        q = request.message.lower()
        if "priority" in q or "today" in q:
            reply = (
                "### Suggested Focus for Today\n\n"
                "Tackle your **High Priority** items first:\n"
                "1. Review upcoming assignment deadlines\n"
                "2. Break large deliverables into 25-minute Pomodoro blocks\n"
                "3. Review key lecture notes before wrapping up"
            )
        elif "explain" in q or "what is" in q:
            reply = (
                f"### Understanding '{request.message}'\n\n"
                "To master this concept effectively:\n"
                "- **Core Idea**: Focus on the underlying definition and why it is needed.\n"
                "- **Key Component**: Identify the inputs, process, and outputs.\n"
                "- **Analogy**: Map the mechanism to an everyday queue or scheduling workflow.\n\n"
                "*Configure `GEMINI_API_KEY` in `backend/.env` for live AI answers.*"
            )
        else:
            reply = (
                f"I received your question: *'{request.message}'*.\n\n"
                "I can help you with:\n"
                "- **Explaining concepts** across your courses\n"
                "- **Breaking down assignments** into step-by-step milestones\n"
                "- **Summarizing lecture notes** and generating flashcards or quizzes\n"
                "- **Prioritizing daily tasks** before deadlines\n\n"
                "*Configure `GEMINI_API_KEY` in `backend/.env` to enable live Gemini responses.*"
            )

        return ChatResponse(
            response=reply,
            session_id=request.session_id,
            timestamp=datetime.now(timezone.utc),
            suggested_followups=[
                "How should I prioritize today's tasks?",
                "Can you break down my next assignment into steps?",
                "Give me 3 active recall study techniques."
            ],
        )

    def _mock_task_suggestions(self, request: TaskAISuggestionRequest) -> TaskAISuggestionResponse:
        return TaskAISuggestionResponse(
            suggested_priority=TaskPriority.HIGH if "assignment" in request.title.lower() or "exam" in request.title.lower() else TaskPriority.MEDIUM,
            priority_reason="High cognitive load and near deadline detected.",
            estimated_total_minutes=120,
            subtasks=self._default_subtasks(request.title),
            study_tips=[
                "Review syllabus guidelines before beginning.",
                "Dedicate an uninterrupted 50-minute block for the core implementation.",
                "Test edge cases before finalizing submission."
            ],
            pitfalls_to_avoid=[
                "Leaving documentation/formatting until the last 15 minutes.",
                "Not reviewing submission guidelines."
            ],
        )

    def _default_subtasks(self, title: str) -> List[SubtaskSuggestion]:
        return [
            SubtaskSuggestion(
                title=f"Review requirements & materials for '{title}'",
                description="Read through problem statement, lecture slides, and rubric.",
                estimated_minutes=20,
                order=1,
            ),
            SubtaskSuggestion(
                title="Draft outline and core solution",
                description="Work on main problems or code implementation.",
                estimated_minutes=60,
                order=2,
            ),
            SubtaskSuggestion(
                title="Verification and error checking",
                description="Double-check calculations, test runs, or citations.",
                estimated_minutes=25,
                order=3,
            ),
            SubtaskSuggestion(
                title="Final review & submit",
                description="Package final files and upload before deadline.",
                estimated_minutes=15,
                order=4,
            ),
        ]

    def _mock_note_summary(self, request: NoteAISummarizeRequest) -> NoteAISummarizeResponse:
        lines = [line.strip() for line in request.content.split("\n") if line.strip()]
        preview = lines[0] if lines else "Provided lecture content"
        return NoteAISummarizeResponse(
            summary=f"Summary of {request.title or 'Lecture Notes'}: {preview}. These notes discuss fundamental concepts, properties, and practical applications in the curriculum.",
            key_takeaways=[
                "Core definitions and primary theoretical frameworks.",
                "Critical relationships between components and workflows.",
                "Standard practical application methods and formulas.",
            ],
            high_yield_exam_points=[
                "Short-answer definitions on fundamental terminology.",
                "Comparison questions (trade-offs and advantages).",
            ],
            suggested_tags=["academics", request.subject or "study-notes", "exam-prep"],
            suggested_title=request.title or "Consolidated Study Notes",
        )

    def _mock_flashcards(
        self,
        request: NoteAIFlashcardsRequest,
    ) -> NoteAIFlashcardsResponse:
        """Fallback flashcards when Gemini is unavailable."""

        flashcard_templates = [
            (
                "What is the primary objective of this topic?",
                "To understand the core principles and apply them correctly.",
                "Core Objective",
            ),
            (
                "What are the key concepts to remember?",
                "Focus on the main definitions, relationships, and workflows.",
                "Key Concepts",
            ),
            (
                "What is a common practical application?",
                "Apply the concept to a realistic problem or academic example.",
                "Application",
            ),
            (
                "What is an important trade-off?",
                "Different approaches may balance time, space, complexity, or accuracy.",
                "Trade-offs",
            ),
            (
                "What is a common mistake to avoid?",
                "Avoid memorizing steps without understanding the underlying concept.",
                "Common Mistake",
            ),
        ]

        cards = []

        for index in range(request.card_count):
            template = flashcard_templates[index % len(flashcard_templates)]

            cards.append(
                StudyFlashcard(
                    id=index + 1,
                    front_question=template[0],
                    back_answer=template[1],
                    concept=template[2],
                )
            )

        return NoteAIFlashcardsResponse(
            note_topic=request.focus_topic or "Study Review",
            flashcards=cards,
        )

    def _mock_quiz(
        self,
        request: NoteAIQuizRequest,
    ) -> NoteAIQuizResponse:
        """Fallback quiz when Gemini is unavailable."""

        quiz_templates = [
            (
                "Which approach is generally best for learning a new topic?",
                [
                    "Passive re-reading",
                    "Active recall and practice",
                    "Cramming at the last minute",
                    "Skipping foundational concepts",
                ],
                1,
                "Active recall and practice improve understanding and retention.",
            ),
            (
                "What should you identify first when studying a concept?",
                [
                    "The core definition",
                    "Only advanced examples",
                    "The final exam answer",
                    "Unrelated topics",
                ],
                0,
                "Understanding the core definition provides a foundation for deeper learning.",
            ),
            (
                "Which strategy helps reinforce learning over time?",
                [
                    "Avoiding revision",
                    "Studying only once",
                    "Spaced repetition",
                    "Ignoring mistakes",
                ],
                2,
                "Spaced repetition reinforces information across multiple study sessions.",
            ),
        ]

        questions = []

        for index in range(request.question_count):
            template = quiz_templates[index % len(quiz_templates)]

            questions.append(
                QuizQuestion(
                    id=index + 1,
                    question=template[0],
                    options=template[1],
                    correct_option_index=template[2],
                    explanation=template[3],
                )
            )

        return NoteAIQuizResponse(
            note_topic="Quick Self-Test",
            questions=questions,
        )

    def _extract_or_generate_followups(self, user_msg: str, assistant_reply: str) -> List[str]:
        """Generate context-relevant follow-up prompts based on the conversation topic."""
        combined = f"{user_msg} {assistant_reply}".lower()
        if any(k in combined for k in ("task", "deadline", "schedule", "priority", "plan", "today", "assignment")):
            return [
                "Break the top task into 25-minute blocks.",
                "What should I tackle if I only have 1 hour today?",
                "How do I avoid common pitfalls on this assignment?",
            ]
        if any(k in combined for k in ("code", "sql", "query", "algorithm", "function", "bug", "error", "api")):
            return [
                "Show me common edge cases to test for this.",
                "Walk through the time and space complexity.",
                "Give me a short practice problem to implement.",
            ]
        if any(k in combined for k in ("exam", "quiz", "test", "revision", "flashcard", "memorize")):
            return [
                "Quiz me with 3 short exam questions on this.",
                "What are the most common exam mistakes here?",
                "Summarize this into 5 quick revision bullets.",
            ]
        return [
            "Give me one concrete real-world example.",
            "Compare this with a closely related concept.",
            "Create 3 quick self-test questions on this.",
        ]


# Singleton instance for dependency injection across routers
chat_service = ChatService()
