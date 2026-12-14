from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.model import SearchHistory
from app.models.user import User

router = APIRouter(prefix="/history", tags=["Search History"])


@router.post("/{product_name}")
def save_search(
    product_name: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.add(SearchHistory(product_name=product_name, user_id=current_user.id))
    db.commit()
    return {"message": "Search saved"}


@router.get("/")
def get_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(SearchHistory)
        .filter(SearchHistory.user_id == current_user.id)
        .order_by(SearchHistory.searched_at.desc())
        .all()
    )


@router.delete("/{id}")
def delete_history_item(
    id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Filtering by owner means another user's id gives the same 404 as a missing
    # one, so ids can't be probed to learn what exists.
    item = (
        db.query(SearchHistory)
        .filter(SearchHistory.id == id, SearchHistory.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="History item not found")
    db.delete(item)
    db.commit()
    return {"message": "History item deleted successfully"}
