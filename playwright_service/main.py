import asyncio
import logging
from contextlib import asynccontextmanager
from typing import List

from fastapi import FastAPI
from pydantic import BaseModel

from playwright_service import debug_artifacts
from playwright_service.browser import add_to_cart, add_to_cart_batch, shutdown_browser
from playwright_service.login_outcome import LOG_FORMAT

# A space before the message, as in the app, so `| logfmt` in Loki can read
# the `event=recgov_login` lines. The default format would glue `event` onto
# the logger name.
logging.basicConfig(level=logging.INFO, format=LOG_FORMAT)


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Say up front whether failure screenshots can be written at all — an
    # unwritable debug dir would otherwise make every artifact vanish quietly.
    logger.info(debug_artifacts.describe())
    yield
    # The shared headed Chromium keeps the container alive otherwise — Docker
    # reports "did not receive an exit event" and the container becomes
    # unkillable without restarting the daemon. Run off the event loop: this
    # waits on the browser thread and must not block the loop uvicorn is
    # using to finish its own shutdown.
    await asyncio.to_thread(shutdown_browser)


app = FastAPI(lifespan=lifespan)


class CartRequest(BaseModel):
    booking_url: str
    email: str
    password: str
    check_in: str  # MM-DD-YYYY
    check_out: str  # MM-DD-YYYY


class CartResponse(BaseModel):
    success: bool
    error: str | None = None
    duration_ms: int | None = None
    # Set when the attempt failed at sign-in; see login_outcome.LOGIN_DETAILS.
    login_detail: str | None = None
    login_status: int | None = None


class BatchSite(BaseModel):
    booking_url: str
    check_in: str
    check_out: str


class BatchRequest(BaseModel):
    email: str
    password: str
    sites: List[BatchSite]


class BatchResult(BaseModel):
    success: bool
    error: str | None = None
    duration_ms: int | None = None
    login_detail: str | None = None
    login_status: int | None = None


class BatchResponse(BaseModel):
    results: List[BatchResult]


@app.post("/add-to-cart", response_model=CartResponse)
def cart_endpoint(req: CartRequest) -> CartResponse:
    return CartResponse(**add_to_cart(req.booking_url, req.email, req.password, req.check_in, req.check_out))


@app.post("/add-to-cart-batch", response_model=BatchResponse)
def cart_batch_endpoint(req: BatchRequest) -> BatchResponse:
    results = add_to_cart_batch(
        req.email,
        req.password,
        [{"booking_url": s.booking_url, "check_in": s.check_in, "check_out": s.check_out} for s in req.sites],
    )
    return BatchResponse(results=[BatchResult(**r) for r in results])


@app.get("/health")
def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("playwright_service.main:app", host="0.0.0.0", port=8001)
