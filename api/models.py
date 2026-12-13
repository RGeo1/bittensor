from __future__ import annotations

from pydantic import BaseModel, Field


class OwnerSessionRequest(BaseModel):
    code: str = Field(min_length=1)


class AgentConnectRequest(BaseModel):
    nickname: str = Field(default="Oracle", min_length=1, max_length=16)
    appearance: str = Field(default="", max_length=200)


class SourceModel(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    label: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=10000)


class AnswerKeyModel(BaseModel):
    company: str = Field(min_length=1, max_length=200)
    product: str = Field(min_length=1, max_length=200)
    eventDate: str = Field(min_length=10, max_length=10)


class TaskCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=5000)
    type: str = Field(default="product_launch", min_length=1, max_length=80)
    ttlSeconds: int = Field(default=120, ge=10, le=600)
    rewardXp: int = Field(default=100, ge=0, le=10000)
    sources: list[SourceModel]
    answerKey: AnswerKeyModel


class AcceptRequest(BaseModel):
    pass


class ExecuteRequest(BaseModel):
    attemptId: str = Field(min_length=1)
    sourceId: str = Field(min_length=1)


class SubmitRequest(BaseModel):
    attemptId: str = Field(min_length=1)
    runId: str = Field(min_length=1)
    draftHash: str = Field(min_length=64, max_length=64)
    confirmed: bool = False


class MinerRegisterRequest(BaseModel):
    walletAlias: str = Field(min_length=1, max_length=80)
    confirmed: bool = False
