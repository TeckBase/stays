#pragma once

#include <QDate>
#include <QJsonObject>
#include <QString>
#include <QVariantMap>

struct Booking {
    QString id;
    QString guestName;
    QString propertyName;
    QString city;
    QString mealPlan;
    QString totalPax;
    QString totalAdults;
    QString totalNights;
    QString roomRequirement;
    QString roomType;
    QString checkInDate;
    QString checkOutDate;
    QString reCheckInDate;
    QString reCheckOutDate;
    QString status = "pending";
    QString rate;
    bool advanceRequired = false;
    QString advanceAmount;
    bool advancePaid = false;
    QString notes;
    QString createdAt;
    QString updatedAt;

    QVariantMap toVariantMap(const QDate &today = QDate::currentDate()) const;
    QJsonObject toJson() const;
    static Booking fromVariantMap(const QVariantMap &map);
    static Booking fromJson(const QJsonObject &obj);
};

struct SavedHotel {
    QString propertyName;
    QString city;
    QString defaultRoomType;
    QString defaultMealPlan;
    QString lastRate;
    bool advanceRequired = false;
    int usageCount = 1;
    QString lastUsed;

    QVariantMap toVariantMap() const;
    QJsonObject toJson() const;
    static SavedHotel fromJson(const QJsonObject &obj);
};

namespace BookingFormat {

QString normalizeStatus(const QString &status);
QString formatWhatsAppQuery(const Booking &booking);
Booking parseWhatsAppQuery(const QString &text, const QDate &today = QDate::currentDate());
QDate parseFlexibleDate(const QString &text, const QDate &referenceToday = QDate::currentDate());
int computeNights(const QString &checkIn, const QString &checkOut, const QDate &referenceToday = QDate::currentDate());
QString tomorrowRole(const Booking &booking, const QDate &today = QDate::currentDate());

} // namespace BookingFormat
