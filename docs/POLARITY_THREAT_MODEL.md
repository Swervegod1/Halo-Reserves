# Threat model

Untrusted answers cannot invoke tools or submit scores. SQL values are bound. Account checks precede session reads. Question positions reject stale answers. Database keys prevent double settlement. Fixed-window throttling is process local. Host and origin checks constrain browser access. Only synthetic localhost use is supported.

Residual risks include replay of a stolen static token, malicious local operators, predictable choices, repeated guessing, same-position clarification retries and denial of service. Database file access bypasses application permissions. The financial process must never receive this file or secrets. Same-user OS isolation is insufficient for deployment. Require separate identities and volumes, rotating sessions, privileged audit, signed approvals, distributed limits and independently tested storage controls before external exposure.
