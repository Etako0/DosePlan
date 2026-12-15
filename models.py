from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin
from datetime import datetime, timezone

db = SQLAlchemy()


# USERS TABLE
class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    password_hash = db.Column(db.Text, nullable=False)
    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

    medicines = db.relationship("Medicine", backref="user")


# MEDICINES TABLE
class Medicine(db.Model):
    __tablename__ = "medicines"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id"), nullable=False
    )
    name = db.Column(db.String(100), nullable=False)
    dose = db.Column(db.String(100), nullable=False)
    form = db.Column(db.String(50), nullable=False)
    notes = db.Column(db.Text)
    frequency = db.Column(db.String(50), nullable=False)
    quantity_per_dose = db.Column(db.Numeric(10, 2), nullable=False)
    stock = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    last_refill = db.Column(db.Date)

    reminders = db.relationship("Reminder", backref="medicine")
    history = db.relationship("DoseHistory", backref="medicine")

    __table_args__ = (
        db.CheckConstraint("stock >= 0"),
        db.CheckConstraint("quantity_per_dose > 0"),
    )


# REMINDERS TABLE
class Reminder(db.Model):
    __tablename__ = "reminders"

    id = db.Column(db.Integer, primary_key=True)
    medicine_id = db.Column(
        db.Integer, db.ForeignKey("medicines.id"), nullable=False
    )
    reminder_time = db.Column(db.Time, nullable=False)

    __table_args__ = (
        db.UniqueConstraint("medicine_id", "reminder_time"),
    )


# DOSE HISTORY TABLE
class DoseHistory(db.Model):
    __tablename__ = "dose_history"

    id = db.Column(db.Integer, primary_key=True)
    medicine_id = db.Column(
        db.Integer, db.ForeignKey("medicines.id"), nullable=False
    )
    dose_date = db.Column(db.Date, nullable=False)
    scheduled_time = db.Column(db.Time, nullable=False)
    status = db.Column(db.String(20), nullable=False)
    snoozed_until = db.Column(db.DateTime(timezone=True))
    recorded_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        db.UniqueConstraint(
            "medicine_id", "dose_date", "scheduled_time"
        ),
        db.CheckConstraint(
            "status IN ('Taken', 'Skipped', 'Missed', 'Snoozed')"
        ),
    )


# CAREGIVERS TABLE
class Caregiver(db.Model):
    __tablename__ = "caregivers"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id"), nullable=False
    )
    caregiver_id = db.Column(
        db.Integer, db.ForeignKey("users.id"), nullable=True
    )
    contact = db.Column(db.String(150), nullable=False)
    status = db.Column(db.String(20), default="Pending", nullable=False)

    __table_args__ = (
        db.UniqueConstraint("user_id", "contact"),
        db.CheckConstraint(
            "status IN ('Pending', 'Active', 'Revoked')"
        ),
        db.CheckConstraint("user_id <> caregiver_id"),
    )