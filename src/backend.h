#pragma once

#include <QDate>
#include <QList>
#include <QObject>
#include <QTimer>
#include <QVariantList>
#include <QVariantMap>

#include "booking.h"

class Backend : public QObject {
    Q_OBJECT
    Q_PROPERTY(QVariantList bookings READ filteredBookings NOTIFY bookingsChanged)
    Q_PROPERTY(QVariantMap selectedBooking READ selectedBooking NOTIFY selectionChanged)
    Q_PROPERTY(QString selectedId READ selectedId NOTIFY selectionChanged)
    Q_PROPERTY(bool hasSelected READ hasSelected NOTIFY selectionChanged)
    Q_PROPERTY(QString activeFilter READ activeFilter NOTIFY filterChanged)
    Q_PROPERTY(QString searchQuery READ searchQuery NOTIFY filterChanged)
    Q_PROPERTY(QVariantMap counts READ counts NOTIFY bookingsChanged)
    Q_PROPERTY(QVariantList savedHotels READ savedHotels NOTIFY hotelsChanged)
    Q_PROPERTY(QString statusKey READ statusKey NOTIFY statusChanged)
    Q_PROPERTY(int statusTick READ statusTick NOTIFY statusChanged)
    Q_PROPERTY(QString tomorrowLabel READ tomorrowLabel CONSTANT)

public:
    explicit Backend(const QString &dataFile = {}, const QDate &todayOverride = QDate(), QObject *parent = nullptr);

    QVariantList filteredBookings() const;
    QVariantMap selectedBooking() const;
    QString selectedId() const { return m_selectedId; }
    bool hasSelected() const { return !selectedBooking().isEmpty(); }
    QString activeFilter() const { return m_activeFilter; }
    QString searchQuery() const { return m_searchQuery; }
    QVariantMap counts() const;
    QVariantList savedHotels() const;
    QString statusKey() const { return m_statusKey; }
    int statusTick() const { return m_statusTick; }
    QString tomorrowLabel() const;

    Q_INVOKABLE void setFilter(const QString &filter);
    Q_INVOKABLE void setSearchQuery(const QString &query);
    Q_INVOKABLE void selectBooking(const QString &id);
    Q_INVOKABLE void selectOffset(int delta);
    Q_INVOKABLE QString saveBooking(const QVariantMap &fields);
    Q_INVOKABLE void setBookingStatus(const QString &id, const QString &status);
    Q_INVOKABLE void setAdvancePaid(const QString &id, bool paid);
    Q_INVOKABLE void deleteBooking(const QString &id);
    Q_INVOKABLE QVariantMap parseQueryText(const QString &text) const;
    Q_INVOKABLE QString importQueryText(const QString &text);
    Q_INVOKABLE void copyQuery(const QString &id);
    Q_INVOKABLE QVariantList matchingHotels(const QString &query) const;
    Q_INVOKABLE void removeSavedHotel(const QString &propertyName);
    Q_INVOKABLE QString calculateNights(const QString &checkIn, const QString &checkOut) const;
    Q_INVOKABLE void clearStatus();

signals:
    void bookingsChanged();
    void selectionChanged();
    void filterChanged();
    void hotelsChanged();
    void statusChanged();

private:
    QDate effectiveToday() const;
    void load();
    bool persist();
    void upsertHotelFromBooking(const Booking &booking, bool incrementUsage);
    void ensureValidSelection();
    void postStatus(const QString &key);
    int indexOfBooking(const QString &id) const;
    bool matchesFilter(const Booking &b) const;
    bool matchesSearch(const Booking &b) const;

    QString m_dataFile;
    QDate m_todayOverride;
    QList<Booking> m_bookings;
    QList<SavedHotel> m_savedHotels;
    QString m_selectedId;
    QString m_activeFilter = "all";
    QString m_searchQuery;
    QString m_statusKey;
    int m_statusTick = 0;
    QTimer m_statusTimer;
};
