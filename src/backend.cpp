#include "backend.h"

#include <QClipboard>
#include <QDateTime>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QGuiApplication>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QSaveFile>
#include <QStandardPaths>
#include <QUuid>
#include <algorithm>

Backend::Backend(const QString &dataFile, const QDate &todayOverride, QObject *parent)
    : QObject(parent), m_todayOverride(todayOverride) {
    if (!dataFile.isEmpty()) {
        m_dataFile = dataFile;
    } else {
        const QString envFile = qEnvironmentVariable("STAYS_DATA_FILE");
        if (!envFile.isEmpty()) {
            m_dataFile = envFile;
        } else {
            const QString base = QStandardPaths::writableLocation(QStandardPaths::AppDataLocation);
            m_dataFile = base + "/stays.json";
        }
    }

    m_statusTimer.setSingleShot(true);
    m_statusTimer.setInterval(2600);
    connect(&m_statusTimer, &QTimer::timeout, this, &Backend::clearStatus);

    load();
}

QDate Backend::effectiveToday() const {
    return m_todayOverride.isValid() ? m_todayOverride : QDate::currentDate();
}

QString Backend::tomorrowLabel() const {
    return effectiveToday().addDays(1).toString("dd MMM yyyy");
}

QVariantList Backend::filteredBookings() const {
    const QDate today = effectiveToday();
    QVariantList result;
    for (const Booking &b : m_bookings) {
        if (matchesFilter(b) && matchesSearch(b))
            result.append(b.toVariantMap(today));
    }
    return result;
}

QVariantMap Backend::selectedBooking() const {
    if (m_selectedId.isEmpty())
        return {};
    const int idx = indexOfBooking(m_selectedId);
    if (idx < 0)
        return {};
    const Booking &b = m_bookings.at(idx);
    if (!matchesFilter(b) || !matchesSearch(b))
        return {};
    return b.toVariantMap(effectiveToday());
}

QVariantMap Backend::counts() const {
    const QDate today = effectiveToday();
    int pending = 0;
    int confirmationPending = 0;
    int roomNotAvailable = 0;
    int confirmed = 0;
    int tomorrow = 0;

    for (const Booking &b : m_bookings) {
        const QString s = BookingFormat::normalizeStatus(b.status);
        if (s == "pending")
            ++pending;
        else if (s == "confirmation_pending")
            ++confirmationPending;
        else if (s == "room_not_available")
            ++roomNotAvailable;
        else if (s == "confirmed")
            ++confirmed;

        if (!BookingFormat::tomorrowRole(b, today).isEmpty())
            ++tomorrow;
    }

    return {
        {"all", static_cast<int>(m_bookings.size())},
        {"pending", pending},
        {"confirmation_pending", confirmationPending},
        {"room_not_available", roomNotAvailable},
        {"tomorrow", tomorrow},
        {"confirmed", confirmed},
    };
}

QVariantList Backend::savedHotels() const {
    QVariantList result;
    for (const SavedHotel &hotel : m_savedHotels)
        result.append(hotel.toVariantMap());
    return result;
}

void Backend::setFilter(const QString &filter) {
    static const QStringList valid{"all", "pending", "confirmation_pending", "room_not_available", "tomorrow",
                                   "confirmed"};
    const QString next = valid.contains(filter) ? filter : "all";
    if (m_activeFilter == next)
        return;
    m_activeFilter = next;
    ensureValidSelection();
    emit filterChanged();
    emit bookingsChanged();
    emit selectionChanged();
}

void Backend::setSearchQuery(const QString &query) {
    if (m_searchQuery == query)
        return;
    m_searchQuery = query;
    ensureValidSelection();
    emit filterChanged();
    emit bookingsChanged();
    emit selectionChanged();
}

void Backend::selectBooking(const QString &id) {
    if (m_selectedId == id)
        return;
    m_selectedId = id;
    emit selectionChanged();
}

void Backend::selectOffset(int delta) {
    const QVariantList visible = filteredBookings();
    if (visible.isEmpty())
        return;
    int current = -1;
    for (int i = 0; i < visible.size(); ++i) {
        if (visible.at(i).toMap().value("id").toString() == m_selectedId) {
            current = i;
            break;
        }
    }
    const int next = current < 0 ? 0 : qBound(0, current + delta, static_cast<int>(visible.size()) - 1);
    selectBooking(visible.at(next).toMap().value("id").toString());
}

QString Backend::saveBooking(const QVariantMap &fields) {
    Booking b = Booking::fromVariantMap(fields);
    const QString now = QDateTime::currentDateTimeUtc().toString(Qt::ISODate);
    const QDate today = effectiveToday();

    if (b.totalNights.isEmpty()) {
        const int nights = BookingFormat::computeNights(b.checkInDate, b.checkOutDate, today);
        if (nights > 0)
            b.totalNights = QString::number(nights);
    }

    const int existing = b.id.isEmpty() ? -1 : indexOfBooking(b.id);
    if (existing >= 0) {
        b.createdAt = m_bookings.at(existing).createdAt;
        b.updatedAt = now;
        m_bookings.removeAt(existing);
        m_bookings.prepend(b);
        upsertHotelFromBooking(b, false);
    } else {
        b.id = QUuid::createUuid().toString(QUuid::WithoutBraces);
        b.createdAt = now;
        b.updatedAt = now;
        m_bookings.prepend(b);
        upsertHotelFromBooking(b, true);
    }

    m_selectedId = b.id;
    // If the active status filter would hide the newly saved booking, switch to All so the user sees it immediately.
    if (!matchesFilter(b) || !matchesSearch(b)) {
        m_activeFilter = "all";
        m_searchQuery.clear();
        emit filterChanged();
    }

    if (persist())
        postStatus("saved");
    emit bookingsChanged();
    emit hotelsChanged();
    emit selectionChanged();
    return b.id;
}

void Backend::setBookingStatus(const QString &id, const QString &status) {
    const int idx = indexOfBooking(id);
    if (idx < 0)
        return;
    const QString normalized = BookingFormat::normalizeStatus(status);
    if (m_bookings[idx].status == normalized)
        return;
    m_bookings[idx].status = normalized;
    m_bookings[idx].updatedAt = QDateTime::currentDateTimeUtc().toString(Qt::ISODate);
    ensureValidSelection();
    if (persist())
        postStatus("status_updated");
    emit bookingsChanged();
    emit selectionChanged();
}

void Backend::setAdvancePaid(const QString &id, bool paid) {
    const int idx = indexOfBooking(id);
    if (idx < 0)
        return;
    if (m_bookings[idx].advancePaid == paid)
        return;
    m_bookings[idx].advancePaid = paid;
    if (paid)
        m_bookings[idx].advanceRequired = true;
    m_bookings[idx].updatedAt = QDateTime::currentDateTimeUtc().toString(Qt::ISODate);
    if (persist())
        postStatus("saved");
    emit bookingsChanged();
    emit selectionChanged();
}

void Backend::deleteBooking(const QString &id) {
    const int idx = indexOfBooking(id);
    if (idx < 0)
        return;
    m_bookings.removeAt(idx);
    ensureValidSelection();
    if (persist())
        postStatus("deleted");
    emit bookingsChanged();
    emit selectionChanged();
}

QVariantMap Backend::parseQueryText(const QString &text) const {
    return BookingFormat::parseWhatsAppQuery(text, effectiveToday()).toVariantMap(effectiveToday());
}

QString Backend::importQueryText(const QString &text) {
    Booking b = BookingFormat::parseWhatsAppQuery(text, effectiveToday());
    if (b.guestName.isEmpty() && b.propertyName.isEmpty() && b.city.isEmpty() && b.checkInDate.isEmpty()
        && b.roomType.isEmpty() && b.roomRequirement.isEmpty()) {
        postStatus("import_empty");
        return {};
    }
    const QString now = QDateTime::currentDateTimeUtc().toString(Qt::ISODate);
    b.id = QUuid::createUuid().toString(QUuid::WithoutBraces);
    b.createdAt = now;
    b.updatedAt = now;
    m_bookings.prepend(b);
    upsertHotelFromBooking(b, true);

    m_selectedId = b.id;
    if (!matchesFilter(b) || !matchesSearch(b)) {
        m_activeFilter = "all";
        m_searchQuery.clear();
        emit filterChanged();
    }

    if (persist())
        postStatus("imported");
    emit bookingsChanged();
    emit hotelsChanged();
    emit selectionChanged();
    return b.id;
}

void Backend::copyQuery(const QString &id) {
    const int idx = indexOfBooking(id);
    if (idx < 0)
        return;
    const QString formatted = BookingFormat::formatWhatsAppQuery(m_bookings.at(idx));
    if (auto *clipboard = QGuiApplication::clipboard())
        clipboard->setText(formatted);
    postStatus("copied");
}

QVariantList Backend::matchingHotels(const QString &query) const {
    const QString needle = query.trimmed().toLower();
    QVariantList result;
    for (const SavedHotel &hotel : m_savedHotels) {
        if (needle.isEmpty() || hotel.propertyName.toLower().contains(needle)
            || hotel.city.toLower().contains(needle)) {
            result.append(hotel.toVariantMap());
            if (result.size() >= 8)
                break;
        }
    }
    return result;
}

void Backend::removeSavedHotel(const QString &propertyName) {
    const QString target = propertyName.trimmed();
    for (int i = 0; i < m_savedHotels.size(); ++i) {
        if (m_savedHotels.at(i).propertyName.compare(target, Qt::CaseInsensitive) == 0) {
            m_savedHotels.removeAt(i);
            persist();
            emit hotelsChanged();
            return;
        }
    }
}

QString Backend::calculateNights(const QString &checkIn, const QString &checkOut) const {
    const int nights = BookingFormat::computeNights(checkIn, checkOut, effectiveToday());
    return nights > 0 ? QString::number(nights) : QString();
}

void Backend::clearStatus() {
    if (m_statusKey.isEmpty())
        return;
    m_statusKey.clear();
    emit statusChanged();
}

void Backend::load() {
    QFile file(m_dataFile);
    if (!file.exists() || !file.open(QIODevice::ReadOnly)) {
        ensureValidSelection();
        return;
    }

    const QJsonDocument doc = QJsonDocument::fromJson(file.readAll());
    if (!doc.isObject()) {
        ensureValidSelection();
        return;
    }

    const QJsonObject root = doc.object();
    const QJsonArray bookingsArr = root.value("bookings").toArray();
    for (const QJsonValue &val : bookingsArr) {
        if (val.isObject())
            m_bookings.append(Booking::fromJson(val.toObject()));
    }

    const QJsonArray hotelsArr = root.value("hotels").toArray();
    for (const QJsonValue &val : hotelsArr) {
        if (val.isObject()) {
            const SavedHotel hotel = SavedHotel::fromJson(val.toObject());
            if (!hotel.propertyName.isEmpty())
                m_savedHotels.append(hotel);
        }
    }

    std::sort(m_savedHotels.begin(), m_savedHotels.end(), [](const SavedHotel &a, const SavedHotel &b) {
        return a.lastUsed > b.lastUsed;
    });

    ensureValidSelection();
}

bool Backend::persist() {
    const QFileInfo info(m_dataFile);
    if (!QDir().mkpath(info.absolutePath())) {
        postStatus("save_failed");
        return false;
    }

    QJsonArray bookingsArr;
    for (const Booking &b : m_bookings)
        bookingsArr.append(b.toJson());

    QJsonArray hotelsArr;
    for (const SavedHotel &h : m_savedHotels)
        hotelsArr.append(h.toJson());

    const QJsonObject root{
        {"version", 1},
        {"bookings", bookingsArr},
        {"hotels", hotelsArr},
    };

    QSaveFile file(m_dataFile);
    file.setDirectWriteFallback(false);
    if (!file.open(QIODevice::WriteOnly)) {
        postStatus("save_failed");
        return false;
    }
    const QByteArray payload = QJsonDocument(root).toJson(QJsonDocument::Indented);
    if (file.write(payload) != payload.size() || !file.commit()) {
        file.cancelWriting();
        postStatus("save_failed");
        return false;
    }
    return true;
}

void Backend::upsertHotelFromBooking(const Booking &booking, bool incrementUsage) {
    const QString name = booking.propertyName.trimmed();
    if (name.isEmpty())
        return;

    const QString now = QDateTime::currentDateTimeUtc().toString(Qt::ISODate);
    for (int i = 0; i < m_savedHotels.size(); ++i) {
        if (m_savedHotels.at(i).propertyName.compare(name, Qt::CaseInsensitive) == 0) {
            SavedHotel hotel = m_savedHotels.takeAt(i);
            hotel.propertyName = name;
            if (!booking.city.isEmpty())
                hotel.city = booking.city;
            if (!booking.roomType.isEmpty())
                hotel.defaultRoomType = booking.roomType;
            if (!booking.mealPlan.isEmpty())
                hotel.defaultMealPlan = booking.mealPlan;
            if (!booking.rate.isEmpty())
                hotel.lastRate = booking.rate;
            hotel.advanceRequired = booking.advanceRequired;
            if (incrementUsage)
                ++hotel.usageCount;
            hotel.lastUsed = now;
            m_savedHotels.prepend(hotel);
            return;
        }
    }

    SavedHotel hotel;
    hotel.propertyName = name;
    hotel.city = booking.city;
    hotel.defaultRoomType = booking.roomType;
    hotel.defaultMealPlan = booking.mealPlan;
    hotel.lastRate = booking.rate;
    hotel.advanceRequired = booking.advanceRequired;
    hotel.usageCount = 1;
    hotel.lastUsed = now;
    m_savedHotels.prepend(hotel);
}

void Backend::ensureValidSelection() {
    const QVariantList visible = filteredBookings();
    if (visible.isEmpty()) {
        m_selectedId.clear();
        return;
    }
    for (const QVariant &item : visible) {
        if (item.toMap().value("id").toString() == m_selectedId)
            return;
    }
    m_selectedId = visible.first().toMap().value("id").toString();
}

void Backend::postStatus(const QString &key) {
    m_statusKey = key;
    ++m_statusTick;
    m_statusTimer.start();
    emit statusChanged();
}

int Backend::indexOfBooking(const QString &id) const {
    for (int i = 0; i < m_bookings.size(); ++i) {
        if (m_bookings.at(i).id == id)
            return i;
    }
    return -1;
}

bool Backend::matchesFilter(const Booking &b) const {
    if (m_activeFilter == "all")
        return true;
    if (m_activeFilter == "tomorrow")
        return !BookingFormat::tomorrowRole(b, effectiveToday()).isEmpty();
    return BookingFormat::normalizeStatus(b.status) == m_activeFilter;
}

bool Backend::matchesSearch(const Booking &b) const {
    const QString needle = m_searchQuery.trimmed().toLower();
    if (needle.isEmpty())
        return true;
    return b.guestName.toLower().contains(needle) || b.propertyName.toLower().contains(needle)
        || b.city.toLower().contains(needle) || b.roomType.toLower().contains(needle)
        || b.mealPlan.toLower().contains(needle) || b.roomRequirement.toLower().contains(needle)
        || b.notes.toLower().contains(needle);
}
