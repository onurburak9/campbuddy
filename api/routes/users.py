import logging
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from api.deps import get_db_dep, get_current_user
from api.schemas import ProfileUpdate, ProfileResponse
from api.auth import verify_password
from config.settings import get_settings
from core.services.users import update_profile
from core.services.exceptions import NotFound

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/me", response_model=ProfileResponse)
def get_profile(
    db: Session = Depends(get_db_dep),
    user=Depends(get_current_user),
):
    return user


@router.patch("/me", response_model=ProfileResponse)
def patch_profile(
    body: ProfileUpdate,
    db: Session = Depends(get_db_dep),
    user=Depends(get_current_user),
):
    settings = get_settings()
    data = body.dict(exclude_unset=True)
    current_password = data.pop("current_password", None)
    # Changing the sign-in email needs the password, so a borrowed session
    # can't take the account over (#155).
    if "email" in data and data["email"] != user.email:
        if not (current_password and user.hashed_password and verify_password(current_password, user.hashed_password)):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Enter your current password to change your email.",
            )
    try:
        return update_profile(db, user.id, data, settings.encryption_key)
    except NotFound:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already in use")
