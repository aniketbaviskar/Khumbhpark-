# KumbhPark — Error Handling

## Standard Error Response Envelope
All API errors are handled by centralized error middleware (`backend/src/middlewares/errorHandler.ts`) using `AppError` subclasses:

```json
{
  "success": false,
  "message": "Human-readable error explanation",
  "code": "VALIDATION_ERROR",
  "errors": [
    { "field": "phone", "message": "Phone number must be exactly 10 digits." }
  ]
}
```

## Standard Error Codes & HTTP Status Mapping
- `400 BAD_REQUEST` — Malformed JSON or missing required header/CSRF payload
- `401 UNAUTHORIZED` / `SESSION_EXPIRED` — Unauthenticated or idle-expired session
- `403 FORBIDDEN` / `CSRF_INVALID` — Insufficient role, ownership violation, suspended account, or invalid CSRF token
- `404 NOT_FOUND` — Resource missing or listing not publicly visible
- `409 CONFLICT` — Duplicate email, overlapping booking / capacity reached, non-pending booking decision, active booking blocks delete
- `422 UNPROCESSABLE_ENTITY` (`VALIDATION_ERROR`) — Field format, boundary, or business validation failure
- `429 TOO_MANY_REQUESTS` (`RATE_LIMITED`) — Login lockout or burst limit exceeded
- `500 INTERNAL_ERROR` — Unexpected server failure (no stack trace in production)
- `503 SERVICE_UNAVAILABLE` — Database connectivity outage (`NFR-20`)
