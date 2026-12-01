from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from api.deps import get_db_dep, get_current_admin
from api.schemas import (
    AdminCartSummaryResponse,
    AdminConfigResponse,
    AdminUserResponse,
    AdminScanResponse,
    AdminScanDetailResponse,
    ScanResponse,
    ScanResultResponse,
    ScanRunResponse,
)
from config.settings import get_settings
from core.services import users as users_svc
from core.services import scans as scans_svc
from core.services import history as history_svc
from core.services import admin_insights as insights_svc
from db.models import ScanOutcome

router = APIRouter(dependencies=[Depends(get_current_admin)])


@router.get("/users", response_model=List[AdminUserResponse])
def list_users(db: Session = Depends(get_db_dep)):
    return [
        AdminUserResponse(
            id=u.id,
            email=u.email,
            is_admin=u.is_admin,
            scan_limit=u.scan_limit,
            scans_used=count,
            has_telegram=bool(u.telegram_chat_id),
            created_at=u.created_at,
        )
        for u, count in users_svc.list_users_with_scan_counts(db)
    ]


@router.get("/config", response_model=AdminConfigResponse)
def get_config():
    settings = get_settings()
    return AdminConfigResponse(
        grafana_url=settings.grafana_url.rstrip("/") or None,
        grafana_logs_datasource_uid=settings.grafana_logs_datasource_uid,
        grafana_logs_container=settings.grafana_logs_container,
    )


@router.get("/scans", response_model=List[AdminScanResponse])
def list_scans(owner_id: Optional[int] = Query(default=None), db: Session = Depends(get_db_dep)):
    scans = scans_svc.list_all_scans(db, owner_id=owner_id)
    health = insights_svc.scan_health(db, scans)
    return [
        AdminScanResponse(
            id=s.id,
            user_id=s.user_id,
            user_email=s.user.email,
            provider=s.provider,
            name=s.name,
            status=s.status,
            polling_interval=s.polling_interval,
            auto_book=s.auto_book,
            created_at=s.created_at,
            last_run_at=health[s.id].last_run_at,
            next_run_at=health[s.id].next_run_at,
            checks_ok_24h=health[s.id].checks_ok_24h,
            failing=health[s.id].failing,
        )
        for s in scans
    ]


@router.get("/cart-summary", response_model=AdminCartSummaryResponse)
def cart_summary(days: int = Query(default=1, ge=1, le=90), db: Session = Depends(get_db_dep)):
    return insights_svc.cart_summary(db, days)


@router.get("/scans/{scan_id}", response_model=AdminScanDetailResponse)
def get_scan_detail(scan_id: int, db: Session = Depends(get_db_dep)):
    scan = scans_svc.get_scan(db, scan_id, admin=True)
    return AdminScanDetailResponse(**ScanResponse.from_orm(scan).dict(), user_email=scan.user.email)


@router.get("/scans/{scan_id}/runs", response_model=List[ScanRunResponse])
def list_scan_runs(
    scan_id: int,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    outcome: Optional[ScanOutcome] = Query(default=None),
    started_after: Optional[datetime] = Query(default=None),
    db: Session = Depends(get_db_dep),
):
    return history_svc.list_runs(
        db, scan_id, page=page, page_size=page_size,
        outcome=outcome, started_after=started_after, admin=True,
    )


@router.get("/scans/{scan_id}/results", response_model=List[ScanResultResponse])
def list_scan_results(
    scan_id: int,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db_dep),
):
    return history_svc.list_results(db, scan_id, page=page, page_size=page_size, admin=True)


@router.get("/scans/{scan_id}/alerts", response_model=List[ScanResultResponse])
def list_scan_alerts(
    scan_id: int,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db_dep),
):
    return insights_svc.list_alerts(db, scan_id, page=page, page_size=page_size)


@router.get("/scans/{scan_id}/cart-summary", response_model=AdminCartSummaryResponse)
def scan_cart_summary(scan_id: int, days: int = Query(default=7, ge=1, le=90), db: Session = Depends(get_db_dep)):
    return insights_svc.cart_summary(db, days, scan_id=scan_id)


@router.post("/scans/{scan_id}/pause", response_model=ScanResponse)
def pause_scan(scan_id: int, db: Session = Depends(get_db_dep)):
    return scans_svc.pause_scan(db, scan_id, admin=True)


@router.post("/scans/{scan_id}/resume", response_model=ScanResponse)
def resume_scan(scan_id: int, db: Session = Depends(get_db_dep)):
    return scans_svc.resume_scan(db, scan_id, admin=True)


@router.delete("/scans/{scan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_scan(scan_id: int, db: Session = Depends(get_db_dep)):
    scans_svc.delete_scan(db, scan_id, admin=True)
