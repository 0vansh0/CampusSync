# QR Scanner Testing

The check-in screen dynamically imports `html5-qrcode` only when scanning is opened, requests the environment-facing camera, submits decoded credentials to the server verifier, and stops/clears the reader when scanner mode exits or the route unmounts. Manual roll-number or booking-reference lookup remains available and uses the authorized server endpoint.

The scanner has a camera-access failure message and does not treat decoding as admission approval. The current interface does not expose camera switching or torch controls. Automated unit tests do not exercise a real camera.

**Runtime results:** camera permission, QR decoding, duplicate scan, device capability, camera cleanup and physical-device tests are **BLOCKED** because there is no authenticated browser session/device-backed QA environment available in this run.
