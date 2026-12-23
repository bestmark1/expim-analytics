"""Vercel Python Serverless entrypoint для FastAPI-приложения EXPIM."""

from backend.app import app

__all__ = ["app"]
