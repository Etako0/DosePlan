from datetime import datetime, date, timedelta, timezone
from decimal import Decimal, InvalidOperation
from flask import send_from_directory, redirect
from pathlib import Path
from werkzeug.security import generate_password_hash, check_password_hash
from sqlalchemy.exc import IntegrityError
import re
from flask import Flask, request, jsonify
from models import db, User, Medicine, Reminder, DoseHistory, Caregiver
from dotenv import load_dotenv
from sqlalchemy import text
import os
from flask_login import (
    LoginManager,
    login_user,
    logout_user,
    login_required,
    current_user
)
load_dotenv()

app = Flask(__name__)

database_url = os.getenv("DATABASE_URL")

if not database_url:
    raise RuntimeError("DATABASE_URL is missing from .env")

app.config["SQLALCHEMY_DATABASE_URI"] = database_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db.init_app(app)
app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]

login_manager = LoginManager()
login_manager.init_app(app)


@login_manager.user_loader
def load_user(user_id):
    return db.session.get(User, int(user_id))


@login_manager.unauthorized_handler
def unauthorized():
    return jsonify({"message": "Please log in first"}), 401

FRONTEND_DIR = Path(__file__).resolve().parent.parent


@app.route("/")
def home():
    return redirect("/login.html")


@app.route("/login.html")
def login_page():
    return send_from_directory(FRONTEND_DIR, "login.html")


@app.route("/register.html")
def register_page():
    return send_from_directory(FRONTEND_DIR, "register.html")


@app.route("/index.html")
def dashboard():
    if not current_user.is_authenticated:
        return redirect("/login.html")

    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/style.css")
def stylesheet():
    return send_from_directory(FRONTEND_DIR, "style.css")


@app.route("/app.js")
def javascript():
    return send_from_directory(FRONTEND_DIR, "app.js")


@app.route("/auth.js")
def authentication_script():
    return send_from_directory(FRONTEND_DIR, "auth.js")

@app.route("/test-db")
def test_db():
    try:
        db.session.execute(text("SELECT 1"))
        return "Database connected successfully!"
    except Exception:
        return "Database connection failed.", 500


@app.cli.command("create-tables")
def create_tables():
    db.create_all()
    print("Database tables created successfully!")
    
@app.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "Invalid request"}), 400

    fields = ["full_name", "email", "password"]

    if not all(isinstance(data.get(field), str) for field in fields):
        return jsonify({"message": "All fields are required"}), 400

    full_name = data["full_name"].strip()
    email = data["email"].strip().lower()
    password = data["password"]

    if not full_name or not email or not password.strip():
        return jsonify({"message": "All fields are required"}), 400

    if len(full_name) > 100 or len(email) > 150:
        return jsonify({"message": "Name or email is too long"}), 400

    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return jsonify({"message": "Enter a valid email address"}), 400

    if len(password) < 15 or len(password) > 128:
        return jsonify({
            "message": "Password must contain 15 to 128 characters"
        }), 400

    hashed_password = generate_password_hash(password)

    new_user = User(
        full_name=full_name,
        email=email,
        password_hash=hashed_password
    )

    try:
        db.session.add(new_user)
        db.session.commit()

        return jsonify({
            "message": "Account created successfully!"
        }), 201

    except IntegrityError:
        db.session.rollback()

        return jsonify({
            "message": "Unable to register with this email"
        }), 409
        
@app.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "Invalid request"}), 400

    email = data.get("email")
    password = data.get("password")

    if not isinstance(email, str) or not isinstance(password, str):
        return jsonify({"message": "Email and password required"}), 400

    email = email.strip().lower()

    user = User.query.filter_by(email=email).first()

    if user and check_password_hash(user.password_hash, password):
        login_user(user)

        return jsonify({
            "message": "Login successful!",
            "full_name": user.full_name
        }), 200

    return jsonify({
        "message": "Invalid email or password"
    }), 401


@app.route("/logout", methods=["POST"])
@login_required
def logout():
    logout_user()

    return jsonify({
        "message": "Logged out successfully!"
    }), 200


@app.route("/profile", methods=["GET"])
@login_required
def profile():
    return jsonify({
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email
    }), 200

@app.route("/medicines", methods=["GET"])
@login_required
def get_medicines():

    medicines = Medicine.query.filter_by(
        user_id=current_user.id
    ).all()

    medicine_list = []

    for medicine in medicines:

        medicine_list.append({
            "id": medicine.id,
            "name": medicine.name,
            "dose": medicine.dose,
            "form": medicine.form,
            "notes": medicine.notes,
            "freq": medicine.frequency,
            "qty": float(medicine.quantity_per_dose),
            "stock": float(medicine.stock),
            "refill": (
                medicine.last_refill.isoformat()
                if medicine.last_refill else None
            ),
            "times": sorted([
                reminder.reminder_time.strftime("%H:%M")
                for reminder in medicine.reminders
            ])
        })

    return jsonify(medicine_list), 200

@app.route("/medicines", methods=["POST"])
@app.route("/medicines/<int:medicine_id>", methods=["PUT"])
@login_required
def add_medicine(medicine_id=None):

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "Invalid request"}), 400

    name = data.get("name")
    dose = data.get("dose")
    form = data.get("form")
    notes = data.get("notes", "")
    frequency = data.get("freq")
    times = data.get("times", [])

    if not all(
        isinstance(value, str) and value.strip()
        for value in [name, dose, form, frequency]
    ):
        return jsonify({"message": "Complete all required fields"}), 400

    if not isinstance(notes, str):
        return jsonify({"message": "Invalid notes"}), 400

    if len(name) > 100 or len(dose) > 100 or len(form) > 50:
        return jsonify({"message": "Input is too long"}), 400

    if frequency not in ["Every day", "Weekdays", "Weekends"]:
        return jsonify({"message": "Invalid frequency"}), 400

    if not isinstance(times, list) or not times:
        return jsonify({"message": "Select a reminder time"}), 400

    try:
        qty = Decimal(str(data.get("qty")))
        stock = Decimal(str(data.get("stock")))

        if not qty.is_finite() or not stock.is_finite():
            raise ValueError

        if not (0 < qty <= 99999999.99 and 0 <= stock <= 99999999.99):
            raise ValueError

        if qty.as_tuple().exponent < -2 or stock.as_tuple().exponent < -2:
            raise ValueError

        reminder_times = [
            datetime.strptime(time, "%H:%M").time()
            for time in times
        ]

    except (ValueError, TypeError, InvalidOperation):
        return jsonify({
            "message": "Invalid quantity, stock or reminder time"
        }), 400

    if len(reminder_times) != len(set(reminder_times)):
        return jsonify({
            "message": "Duplicate reminder times are not allowed"
        }), 400

    if medicine_id is not None:

        medicine = Medicine.query.filter_by(
            id=medicine_id,
            user_id=current_user.id
        ).first()

        if not medicine:
            return jsonify({
                "message": "Medicine not found"
            }), 404

        medicine.name = name.strip()
        medicine.dose = dose.strip()
        medicine.form = form.strip()
        medicine.notes = notes
        medicine.frequency = frequency
        medicine.quantity_per_dose = qty
        medicine.stock = stock

        Reminder.query.filter_by(
            medicine_id=medicine.id
        ).delete()

    else:

        medicine = Medicine(
            user_id=current_user.id,
            name=name.strip(),
            dose=dose.strip(),
            form=form.strip(),
            notes=notes,
            frequency=frequency,
            quantity_per_dose=qty,
            stock=stock
        )

    try:
        db.session.add(medicine)
        db.session.flush()

        for time in reminder_times:
            reminder = Reminder(
                medicine_id=medicine.id,
                reminder_time=time
            )

            db.session.add(reminder)

        db.session.commit()

        return jsonify({
            "message": "Medicine updated successfully!"
            if medicine_id is not None
            else "Medicine added successfully!",
            "id": medicine.id
        }), 200 if medicine_id is not None else 201
        
    except IntegrityError:
        db.session.rollback()

        return jsonify({
            "message": "Unable to save medicine"
        }), 409
        
@app.route("/medicines/<int:medicine_id>/refill", methods=["PUT"])
@login_required
def refill_medicine(medicine_id):

    medicine = Medicine.query.filter_by(
        id=medicine_id,
        user_id=current_user.id
    ).first()

    if not medicine:
        return jsonify({
            "message": "Medicine not found"
        }), 404

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "Invalid request"}), 400

    try:
        stock = Decimal(str(data.get("stock")))

        if not stock.is_finite():
            raise ValueError

        if stock < 0 or stock > Decimal("99999999.99"):
            raise ValueError

        if stock.as_tuple().exponent < -2:
            raise ValueError

    except (ValueError, InvalidOperation):
        return jsonify({
            "message": "Enter a valid stock quantity"
        }), 400

    medicine.stock = stock
    medicine.last_refill = date.today()

    db.session.commit()

    return jsonify({
        "message": "Stock updated successfully!",
        "stock": float(medicine.stock),
        "refill": medicine.last_refill.isoformat()
    }), 200
    
@app.route("/dose-history", methods=["GET"])
@login_required
def get_dose_history():

    records = (
        DoseHistory.query
        .join(Medicine)
        .filter(Medicine.user_id == current_user.id)
        .order_by(
            DoseHistory.dose_date.desc(),
            DoseHistory.scheduled_time.asc()
        )
        .all()
    )

    history = []

    for record in records:

        history.append({
            "id": record.id,
            "medicine_id": record.medicine_id,
            "name": record.medicine.name,
            "dose": record.medicine.dose,
            "date": record.dose_date.isoformat(),
            "time": record.scheduled_time.strftime("%H:%M"),
            "status": record.status,
            "snoozed_until": (
                record.snoozed_until.isoformat()
                if record.snoozed_until else None
            ),
            "recorded_at": record.recorded_at.isoformat()
        })

    return jsonify(history), 200

@app.route("/dose-history", methods=["POST"])
@login_required
def record_dose():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "Invalid request"}), 400

    medicine_id = data.get("medicine_id")
    status = data.get("status")

    if status not in ["Taken", "Skipped", "Missed", "Snoozed"]:
        return jsonify({"message": "Invalid dose status"}), 400

    try:
        medicine_id = int(medicine_id)

        dose_date = datetime.strptime(
            data.get("date"), "%Y-%m-%d"
        ).date()

        scheduled_time = datetime.strptime(
            data.get("time"), "%H:%M"
        ).time()

    except (ValueError, TypeError):
        return jsonify({"message": "Invalid dose details"}), 400

    if dose_date > date.today():
        return jsonify({
            "message": "Cannot record a future date"
        }), 400

    medicine = Medicine.query.filter_by(
        id=medicine_id,
        user_id=current_user.id
    ).with_for_update().first()

    if not medicine:
        return jsonify({"message": "Medicine not found"}), 404

    record = DoseHistory.query.filter_by(
        medicine_id=medicine.id,
        dose_date=dose_date,
        scheduled_time=scheduled_time
    ).first()

    if not record:

        reminder = Reminder.query.filter_by(
            medicine_id=medicine.id,
            reminder_time=scheduled_time
        ).first()

        if not reminder:
            return jsonify({
                "message": "Reminder time not found"
            }), 400

        record = DoseHistory(
            medicine_id=medicine.id,
            dose_date=dose_date,
            scheduled_time=scheduled_time
        )

        db.session.add(record)

    previous_status = record.status

    if dose_date == date.today():

        if status == "Taken" and previous_status != "Taken":

            medicine.stock = max(
                0,
                medicine.stock - medicine.quantity_per_dose
            )

        elif previous_status == "Taken" and status != "Taken":

            db.session.rollback()

            return jsonify({
                "message": "Stock reversal requires a separate correction."
            }), 409

    record.status = status
    record.recorded_at = datetime.now(timezone.utc)

    if status == "Snoozed":

        record.snoozed_until = (
            datetime.now(timezone.utc) + timedelta(minutes=10)
        )

    else:
        record.snoozed_until = None

    try:
        db.session.commit()

        return jsonify({
            "message": "Dose recorded successfully!",
            "status": record.status,
            "stock": float(medicine.stock),
            "snoozed_until": (
                record.snoozed_until.isoformat()
                if record.snoozed_until else None
            )
        }), 200

    except IntegrityError:
        db.session.rollback()

        return jsonify({
            "message": "Unable to record dose"
        }), 409
        
@app.route("/caregivers/invite", methods=["POST"])
@login_required
def invite_caregiver():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "Invalid request"}), 400

    email = data.get("email")

    if not isinstance(email, str) or not email.strip():
        return jsonify({
            "message": "Enter a valid email address"
        }), 400

    email = email.strip().lower()

    caregiver = User.query.filter_by(email=email).first()

    if not caregiver:
        return jsonify({
            "message": "Unable to invite this account."
        }), 400

    if caregiver.id == current_user.id:
        return jsonify({
            "message": "You cannot invite yourself."
        }), 400

    existing = Caregiver.query.filter_by(
        user_id=current_user.id,
        caregiver_id=caregiver.id
    ).first()

    if existing:

        if existing.status == "Active":
            return jsonify({
                "message": "Caregiver is already linked."
            }), 409

        if existing.status == "Pending":
            return jsonify({
                "message": "Invitation already pending."
            }), 409

        existing.status = "Pending"

    else:

        invitation = Caregiver(
            user_id=current_user.id,
            caregiver_id=caregiver.id,
            contact=email,
            status="Pending"
        )

        db.session.add(invitation)

    try:
        db.session.commit()

        return jsonify({
            "message": "Invitation sent successfully!"
        }), 201

    except IntegrityError:
        db.session.rollback()

        return jsonify({
            "message": "Unable to send invitation."
        }), 409
        
@app.route("/caregivers", methods=["GET"])
@login_required
def get_caregivers():

    caregivers = Caregiver.query.filter(
        Caregiver.user_id == current_user.id,
        Caregiver.status.in_(["Active", "Pending"])
    ).all()

    results = []

    for caregiver in caregivers:

        results.append({
            "id": caregiver.id,
            "email": caregiver.contact,
            "status": caregiver.status
        })

    return jsonify(results), 200

@app.route("/caregivers/invitations", methods=["GET"])
@login_required
def get_invitations():

    invitations = Caregiver.query.filter_by(
        caregiver_id=current_user.id,
        status="Pending"
    ).all()

    results = []

    for invitation in invitations:

        sender = db.session.get(User, invitation.user_id)

        results.append({
            "id": invitation.id,
            "name": sender.full_name,
            "email": sender.email,
            "status": invitation.status
        })

    return jsonify(results), 200

@app.route("/caregivers/<int:invitation_id>/accept", methods=["PUT"])
@login_required
def accept_invitation(invitation_id):

    invitation = Caregiver.query.filter_by(
        id=invitation_id,
        caregiver_id=current_user.id,
        status="Pending"
    ).first()

    if not invitation:
        return jsonify({
            "message": "Invitation not found."
        }), 404

    invitation.status = "Active"

    db.session.commit()

    return jsonify({
        "message": "Invitation accepted successfully!"
    }), 200
    
@app.route("/caregivers/<int:invitation_id>/decline", methods=["PUT"])
@login_required
def decline_invitation(invitation_id):

    invitation = Caregiver.query.filter_by(
        id=invitation_id,
        caregiver_id=current_user.id,
        status="Pending"
    ).first()

    if not invitation:
        return jsonify({
            "message": "Invitation not found."
        }), 404

    invitation.status = "Revoked"

    db.session.commit()

    return jsonify({
        "message": "Invitation declined."
    }), 200
    
@app.route("/caregivers/<int:caregiver_id>/remove", methods=["PUT"])
@login_required
def remove_caregiver(caregiver_id):

    caregiver = Caregiver.query.filter_by(
        id=caregiver_id,
        user_id=current_user.id
    ).first()

    if not caregiver:
        return jsonify({
            "message": "Caregiver not found."
        }), 404

    caregiver.status = "Revoked"

    db.session.commit()

    return jsonify({
        "message": "Caregiver access removed."
    }), 200
    
@app.route("/caregivers/patients", methods=["GET"])
@login_required
def get_patients():

    relationships = Caregiver.query.filter_by(
        caregiver_id=current_user.id,
        status="Active"
    ).all()

    patients = []

    for relationship in relationships:

        patient = db.session.get(
            User, relationship.user_id
        )

        patients.append({
            "id": patient.id,
            "name": patient.full_name
        })

    return jsonify(patients), 200

@app.route("/caregivers/patients/<int:patient_id>", methods=["GET"])
@login_required
def get_patient_plan(patient_id):

    relationship = Caregiver.query.filter_by(
        user_id=patient_id,
        caregiver_id=current_user.id,
        status="Active"
    ).first()

    if not relationship:
        return jsonify({
            "message": "Access denied."
        }), 403

    patient = db.session.get(User, patient_id)

    medicines = Medicine.query.filter_by(
        user_id=patient_id
    ).all()

    today = date.today()
    weekday = today.weekday()

    doses = []

    for medicine in medicines:

        if medicine.frequency == "Weekdays" and weekday >= 5:
            continue

        if medicine.frequency == "Weekends" and weekday < 5:
            continue

        for reminder in medicine.reminders:

            record = DoseHistory.query.filter_by(
                medicine_id=medicine.id,
                dose_date=today,
                scheduled_time=reminder.reminder_time
            ).first()

            doses.append({
                "name": medicine.name,
                "dose": medicine.dose,
                "time": reminder.reminder_time.strftime("%H:%M"),
                "status": record.status if record else "Unrecorded"
            })

    doses.sort(key=lambda item: item["time"])

    return jsonify({
        "name": patient.full_name,
        "doses": doses
    }), 200
    
            
                        
            
if __name__ == "__main__":
    app.run()