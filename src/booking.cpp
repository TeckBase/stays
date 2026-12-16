#include "booking.h"

#include <QLocale>
#include <QRegularExpression>
#include <QUuid>

namespace {

bool isDigitsOnly(const QString &value) {
    static const QRegularExpression re("^\\d+$");
    return re.match(value.trimmed()).hasMatch();
}

QString formatWithUnit(const QString &value, const QString &unit) {
    const QString trimmed = value.trimmed();
    if (trimmed.isEmpty())
        return " " + unit;
    if (isDigitsOnly(trimmed))
        return trimmed + " " + unit;
    return trimmed;
}

QString stripTrailingUnit(const QString &value, const QString &unitPattern) {
    const QString trimmed = value.trimmed();
    if (trimmed.compare("Adults", Qt::CaseInsensitive) == 0 || trimmed.compare("Nights", Qt::CaseInsensitive) == 0)
        return {};
    const QRegularExpression re("^(\\d+)\\s+" + unitPattern + "$", QRegularExpression::CaseInsensitiveOption);
    const auto match = re.match(trimmed);
    if (match.hasMatch())
        return match.captured(1);
    return trimmed;
}

QString normalizeKey(const QString &raw) {
    QString key = raw.trimmed().toLower();
    key.replace('-', ' ');
    key.replace('_', ' ');
    static const QRegularExpression spaces("\\s+");
    key.replace(spaces, " ");
    return key.trimmed();
}

} // namespace

QVariantMap Booking::toVariantMap(const QDate &today) const {
    return {
        {"id", id},
        {"guestName", guestName},
        {"propertyName", propertyName},
        {"city", city},
        {"mealPlan", mealPlan},
        {"totalPax", totalPax},
        {"totalAdults", totalAdults},
        {"totalNights", totalNights},
        {"roomRequirement", roomRequirement},
        {"roomType", roomType},
        {"checkInDate", checkInDate},
        {"checkOutDate", checkOutDate},
        {"reCheckInDate", reCheckInDate},
        {"reCheckOutDate", reCheckOutDate},
        {"status", BookingFormat::normalizeStatus(status)},
        {"rate", rate},
        {"advanceRequired", advanceRequired},
        {"advanceAmount", advanceAmount},
        {"advancePaid", advancePaid},
        {"notes", notes},
        {"createdAt", createdAt},
        {"updatedAt", updatedAt},
        {"formattedQuery", BookingFormat::formatWhatsAppQuery(*this)},
        {"tomorrowRole", BookingFormat::tomorrowRole(*this, today)},
    };
}

QJsonObject Booking::toJson() const {
    return QJsonObject{
        {"id", id},
        {"guestName", guestName},
        {"propertyName", propertyName},
        {"city", city},
        {"mealPlan", mealPlan},
        {"totalPax", totalPax},
        {"totalAdults", totalAdults},
        {"totalNights", totalNights},
        {"roomRequirement", roomRequirement},
        {"roomType", roomType},
        {"checkInDate", checkInDate},
        {"checkOutDate", checkOutDate},
        {"reCheckInDate", reCheckInDate},
        {"reCheckOutDate", reCheckOutDate},
        {"status", BookingFormat::normalizeStatus(status)},
        {"rate", rate},
        {"advanceRequired", advanceRequired},
        {"advanceAmount", advanceAmount},
        {"advancePaid", advancePaid},
        {"notes", notes},
        {"createdAt", createdAt},
        {"updatedAt", updatedAt},
    };
}

Booking Booking::fromVariantMap(const QVariantMap &map) {
    Booking b;
    b.id = map.value("id").toString().trimmed();
    b.guestName = map.value("guestName").toString().trimmed();
    b.propertyName = map.value("propertyName").toString().trimmed();
    b.city = map.value("city").toString().trimmed();
    b.mealPlan = map.value("mealPlan").toString().trimmed();
    b.totalPax = map.value("totalPax").toString().trimmed();
    b.totalAdults = map.value("totalAdults").toString().trimmed();
    b.totalNights = map.value("totalNights").toString().trimmed();
    b.roomRequirement = map.value("roomRequirement").toString().trimmed();
    b.roomType = map.value("roomType").toString().trimmed();
    b.checkInDate = map.value("checkInDate").toString().trimmed();
    b.checkOutDate = map.value("checkOutDate").toString().trimmed();
    b.reCheckInDate = map.value("reCheckInDate").toString().trimmed();
    b.reCheckOutDate = map.value("reCheckOutDate").toString().trimmed();
    b.status = BookingFormat::normalizeStatus(map.value("status").toString());
    b.rate = map.value("rate").toString().trimmed();
    b.advanceRequired = map.value("advanceRequired").toBool();
    b.advanceAmount = map.value("advanceAmount").toString().trimmed();
    b.advancePaid = map.value("advancePaid").toBool();
    b.notes = map.value("notes").toString().trimmed();
    b.createdAt = map.value("createdAt").toString().trimmed();
    b.updatedAt = map.value("updatedAt").toString().trimmed();
    return b;
}

Booking Booking::fromJson(const QJsonObject &obj) {
    Booking b;
    b.id = obj.value("id").toString().trimmed();
    if (b.id.isEmpty())
        b.id = QUuid::createUuid().toString(QUuid::WithoutBraces);
    b.guestName = obj.value("guestName").toString().trimmed();
    b.propertyName = obj.value("propertyName").toString().trimmed();
    b.city = obj.value("city").toString().trimmed();
    b.mealPlan = obj.value("mealPlan").toString().trimmed();
    b.totalPax = obj.value("totalPax").toString().trimmed();
    b.totalAdults = obj.value("totalAdults").toString().trimmed();
    b.totalNights = obj.value("totalNights").toString().trimmed();
    b.roomRequirement = obj.value("roomRequirement").toString().trimmed();
    b.roomType = obj.value("roomType").toString().trimmed();
    b.checkInDate = obj.value("checkInDate").toString().trimmed();
    b.checkOutDate = obj.value("checkOutDate").toString().trimmed();
    b.reCheckInDate = obj.value("reCheckInDate").toString().trimmed();
    b.reCheckOutDate = obj.value("reCheckOutDate").toString().trimmed();
    b.status = BookingFormat::normalizeStatus(obj.value("status").toString());
    b.rate = obj.value("rate").toString().trimmed();
    b.advanceRequired = obj.value("advanceRequired").toBool(false);
    b.advanceAmount = obj.value("advanceAmount").toString().trimmed();
    b.advancePaid = obj.value("advancePaid").toBool(false);
    b.notes = obj.value("notes").toString().trimmed();
    b.createdAt = obj.value("createdAt").toString().trimmed();
    b.updatedAt = obj.value("updatedAt").toString().trimmed();
    return b;
}

QVariantMap SavedHotel::toVariantMap() const {
    return {
        {"propertyName", propertyName},
        {"city", city},
        {"defaultRoomType", defaultRoomType},
        {"defaultMealPlan", defaultMealPlan},
        {"lastRate", lastRate},
        {"advanceRequired", advanceRequired},
        {"usageCount", usageCount},
        {"lastUsed", lastUsed},
    };
}

QJsonObject SavedHotel::toJson() const {
    return QJsonObject{
        {"propertyName", propertyName},
        {"city", city},
        {"defaultRoomType", defaultRoomType},
        {"defaultMealPlan", defaultMealPlan},
        {"lastRate", lastRate},
        {"advanceRequired", advanceRequired},
        {"usageCount", usageCount},
        {"lastUsed", lastUsed},
    };
}

SavedHotel SavedHotel::fromJson(const QJsonObject &obj) {
    SavedHotel hotel;
    hotel.propertyName = obj.value("propertyName").toString().trimmed();
    hotel.city = obj.value("city").toString().trimmed();
    hotel.defaultRoomType = obj.value("defaultRoomType").toString().trimmed();
    hotel.defaultMealPlan = obj.value("defaultMealPlan").toString().trimmed();
    hotel.lastRate = obj.value("lastRate").toString().trimmed();
    hotel.advanceRequired = obj.value("advanceRequired").toBool(false);
    hotel.usageCount = qMax(1, obj.value("usageCount").toInt(1));
    hotel.lastUsed = obj.value("lastUsed").toString().trimmed();
    return hotel;
}

namespace BookingFormat {

QString normalizeStatus(const QString &status) {
    const QString key = normalizeKey(status);
    if (key == "confirmation pending" || key == "confirmation_pending")
        return "confirmation_pending";
    if (key == "room not available" || key == "room_not_available" || key == "not available" || key == "unavailable")
        return "room_not_available";
    if (key == "confirmed")
        return "confirmed";
    return "pending";
}

QString formatWhatsAppQuery(const Booking &b) {
    const QStringList lines{
        "Guest Name: " + b.guestName.trimmed(),
        "Property Name: " + b.propertyName.trimmed(),
        "City: " + b.city.trimmed(),
        "Meal Plan: " + b.mealPlan.trimmed(),
        "Total Pax: " + formatWithUnit(b.totalPax, "Adults"),
        "Total Adults: " + b.totalAdults.trimmed(),
        "Total Nights: " + formatWithUnit(b.totalNights, "Nights"),
        "Room Requirement: " + b.roomRequirement.trimmed(),
        "Room Type: " + b.roomType.trimmed(),
        "Check-in Date: " + b.checkInDate.trimmed(),
        "Check-out Date: " + b.checkOutDate.trimmed(),
        "",
        "Re Check-in Date: " + b.reCheckInDate.trimmed(),
        "Re Check-out Date: " + b.reCheckOutDate.trimmed(),
    };
    return lines.join('\n');
}

Booking parseWhatsAppQuery(const QString &text, const QDate &today) {
    Booking b;
    const QStringList lines = text.split('\n');
    for (QString line : lines) {
        line = line.trimmed();
        while (!line.isEmpty() && (line.startsWith('-') || line.startsWith('*') || line.startsWith(QChar(0x2022))))
            line = line.mid(1).trimmed();
        const qsizetype colon = line.indexOf(':');
        if (colon <= 0)
            continue;
        const QString key = normalizeKey(line.left(colon));
        const QString value = line.mid(colon + 1).trimmed();

        if (key == "guest name" || key == "guest")
            b.guestName = value;
        else if (key == "property name" || key == "property" || key == "hotel name" || key == "hotel")
            b.propertyName = value;
        else if (key == "city" || key == "destination" || key == "location")
            b.city = value;
        else if (key == "meal plan" || key == "meal")
            b.mealPlan = value;
        else if (key == "total pax" || key == "pax")
            b.totalPax = stripTrailingUnit(value, "adults?");
        else if (key == "total adults" || key == "adults")
            b.totalAdults = value;
        else if (key == "total nights" || key == "nights")
            b.totalNights = stripTrailingUnit(value, "nights?");
        else if (key == "room requirement" || key == "room req" || key == "rooms")
            b.roomRequirement = value;
        else if (key == "room type")
            b.roomType = value;
        else if (key == "check in date" || key == "checkin date" || key == "check in")
            b.checkInDate = value;
        else if (key == "check out date" || key == "checkout date" || key == "check out")
            b.checkOutDate = value;
        else if (key == "re check in date" || key == "re checkin date" || key == "re check in"
                 || key == "recheckin date")
            b.reCheckInDate = value;
        else if (key == "re check out date" || key == "re checkout date" || key == "re check out"
                 || key == "recheckout date")
            b.reCheckOutDate = value;
        else if (key == "rate" || key == "tariff")
            b.rate = value;
        else if (key == "advance required" || key == "advance payment" || key == "advance payment required") {
            const QString v = value.toLower();
            b.advanceRequired = (v == "yes" || v == "true" || v == "required" || v == "1");
        } else if (key == "advance amount" || key == "advance") {
            b.advanceAmount = value;
            if (!value.isEmpty() && value.compare("no", Qt::CaseInsensitive) != 0)
                b.advanceRequired = true;
        } else if (key == "status") {
            b.status = normalizeStatus(value);
        } else if (key == "notes" || key == "remarks") {
            b.notes = value;
        }
    }

    if (b.totalNights.isEmpty()) {
        const int nights = computeNights(b.checkInDate, b.checkOutDate, today);
        if (nights > 0)
            b.totalNights = QString::number(nights);
    }
    return b;
}

QDate parseFlexibleDate(const QString &text, const QDate &referenceToday) {
    QString cleaned = text.trimmed();
    if (cleaned.isEmpty())
        return {};
    const QDate ref = referenceToday.isValid() ? referenceToday : QDate::currentDate();
    if (cleaned.compare("today", Qt::CaseInsensitive) == 0)
        return ref;
    if (cleaned.compare("tomorrow", Qt::CaseInsensitive) == 0)
        return ref.addDays(1);

    // Strip ordinal suffixes (1st, 2nd, 3rd, 18th) so QDate formats parse cleanly.
    static const QRegularExpression ordinal("(\\d+)(?:st|nd|rd|th)\\b", QRegularExpression::CaseInsensitiveOption);
    cleaned.replace(ordinal, "\\1");
    static const QRegularExpression spaces("\\s+");
    cleaned.replace(spaces, " ");

    const QLocale c = QLocale::c();
    static const QStringList fullFormats{
        "yyyy-MM-dd",   "yyyy/MM/dd",  "dd-MM-yyyy",  "d-M-yyyy",     "dd/MM/yyyy",  "d/M/yyyy",
        "dd.MM.yyyy",   "d.M.yyyy",    "d MMM yyyy",  "dd MMM yyyy",  "d-MMM-yyyy",  "dd-MMM-yyyy",
        "d MMMM yyyy",  "dd MMMM yyyy","MMM d yyyy",  "MMMM d yyyy",  "MMM dd yyyy", "d MMM, yyyy",
        "dd MMM, yyyy", "MMM d, yyyy", "MMMM d, yyyy",
    };
    for (const QString &fmt : fullFormats) {
        const QDate parsed = c.toDate(cleaned, fmt);
        if (parsed.isValid())
            return parsed;
    }

    static const QStringList yearlessFormats{
        "d MMM", "dd MMM", "d-MMM", "dd-MMM", "d MMMM", "dd MMMM", "MMM d", "MMMM d", "dd/MM", "d/M", "dd-MM", "d-M",
    };
    for (const QString &fmt : yearlessFormats) {
        const QDate parsed = c.toDate(cleaned, fmt);
        if (parsed.isValid()) {
            QDate withYear(ref.year(), parsed.month(), parsed.day());
            if (!withYear.isValid())
                continue;
            if (withYear.daysTo(ref) > 180)
                withYear = QDate(ref.year() + 1, parsed.month(), parsed.day());
            return withYear;
        }
    }
    return {};
}

int computeNights(const QString &checkIn, const QString &checkOut, const QDate &referenceToday) {
    const QDate inDate = parseFlexibleDate(checkIn, referenceToday);
    const QDate outDate = parseFlexibleDate(checkOut, referenceToday);
    if (!inDate.isValid() || !outDate.isValid())
        return 0;
    const qint64 days = inDate.daysTo(outDate);
    return days > 0 ? static_cast<int>(days) : 0;
}

QString tomorrowRole(const Booking &b, const QDate &today) {
    const QDate ref = today.isValid() ? today : QDate::currentDate();
    const QDate tomorrow = ref.addDays(1);
    const bool checkIn = parseFlexibleDate(b.checkInDate, ref) == tomorrow
                      || parseFlexibleDate(b.reCheckInDate, ref) == tomorrow;
    const bool checkOut = parseFlexibleDate(b.checkOutDate, ref) == tomorrow
                       || parseFlexibleDate(b.reCheckOutDate, ref) == tomorrow;
    if (checkIn && checkOut)
        return "both";
    if (checkIn)
        return "checkin";
    if (checkOut)
        return "checkout";
    return {};
}

} // namespace BookingFormat
