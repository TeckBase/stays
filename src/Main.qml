import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

ApplicationWindow {
    id: win
    width: 1120
    height: 740
    minimumWidth: 820
    minimumHeight: 540
    visible: true
    title: "Stays"
    color: theme.background

    Material.theme: theme.light ? Material.Light : Material.Dark
    Material.accent: theme.accent
    Material.background: theme.background
    Material.foreground: theme.foreground

    readonly property bool rightToLeft: Qt.application.layoutDirection === Qt.RightToLeft
    readonly property bool typing: bookingDialog.opened || importDialog.opened || hotelsDialog.opened
                                || deleteDialog.opened || help.opened || searchField.activeFocus

    function statusLabel(code) {
        if (code === "confirmation_pending") return qsTr("Confirmation Pending")
        if (code === "room_not_available") return qsTr("Room Not Available")
        if (code === "confirmed") return qsTr("Confirmed")
        return qsTr("Pending")
    }

    function statusShortLabel(code) {
        if (code === "confirmation_pending") return qsTr("Confirm Pending")
        if (code === "room_not_available") return qsTr("No Room")
        if (code === "confirmed") return qsTr("Confirmed")
        return qsTr("Pending")
    }

    function statusColor(code) {
        if (code === "confirmation_pending") return theme.colors.orange || theme.colors.yellow
        if (code === "room_not_available") return theme.colors.red
        if (code === "confirmed") return theme.colors.green
        return theme.colors.yellow
    }

    function badgeForeground(c) {
        if (!c) return "black"
        var lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
        return lum > 0.35 ? "black" : "white"
    }

    function tomorrowText(role) {
        if (role === "both") return qsTr("Tomorrow: Check-in & Check-out")
        if (role === "checkin") return qsTr("Tomorrow: Check-in")
        if (role === "checkout") return qsTr("Tomorrow: Check-out")
        return ""
    }

    function bannerText(key) {
        if (key === "copied") return qsTr("Copied WhatsApp query")
        if (key === "imported") return qsTr("Imported booking")
        if (key === "saved") return qsTr("Booking saved")
        if (key === "status_updated") return qsTr("Status updated")
        if (key === "deleted") return qsTr("Booking deleted")
        if (key === "import_empty") return qsTr("Could not read fields from pasted text")
        if (key === "save_failed") return qsTr("Could not write bookings file")
        return ""
    }

    function openSelectedEdit() {
        if (backend.hasSelected)
            bookingDialog.openEdit(backend.selectedBooking)
    }

    function openHotelPrefill(hotel) {
        bookingDialog.openNew({
            propertyName: hotel.propertyName || "",
            city: hotel.city || "",
            roomType: hotel.defaultRoomType || "",
            mealPlan: hotel.defaultMealPlan || "",
            rate: hotel.lastRate || "",
            advanceRequired: !!hotel.advanceRequired
        })
    }

    Shortcut { sequence: "N"; enabled: !win.typing; onActivated: bookingDialog.openNew(null) }
    Shortcut { sequence: "I"; enabled: !win.typing; onActivated: importDialog.openImport() }
    Shortcut { sequence: "E"; enabled: !win.typing && backend.hasSelected; onActivated: win.openSelectedEdit() }
    Shortcut { sequence: "C"; enabled: !win.typing && backend.hasSelected; onActivated: backend.copyQuery(backend.selectedId) }
    Shortcut { sequence: "H"; enabled: !win.typing; onActivated: hotelsDialog.open() }
    Shortcut { sequence: "/"; enabled: !win.typing; onActivated: searchField.forceActiveFocus() }
    Shortcut { sequence: "Up"; enabled: !win.typing; onActivated: backend.selectOffset(-1) }
    Shortcut { sequence: "Down"; enabled: !win.typing; onActivated: backend.selectOffset(1) }
    Shortcut { sequence: "1"; enabled: !win.typing; onActivated: backend.setFilter("all") }
    Shortcut { sequence: "2"; enabled: !win.typing; onActivated: backend.setFilter("pending") }
    Shortcut { sequence: "3"; enabled: !win.typing; onActivated: backend.setFilter("confirmation_pending") }
    Shortcut { sequence: "4"; enabled: !win.typing; onActivated: backend.setFilter("room_not_available") }
    Shortcut { sequence: "5"; enabled: !win.typing; onActivated: backend.setFilter("tomorrow") }
    Shortcut { sequence: "6"; enabled: !win.typing; onActivated: backend.setFilter("confirmed") }
    Shortcut { sequence: "Delete"; enabled: !win.typing && backend.hasSelected; onActivated: deleteDialog.open() }
    Shortcut { sequence: "?"; enabled: !searchField.activeFocus; onActivated: help.opened ? help.close() : help.open() }
    Shortcut { sequence: "Q"; enabled: !win.typing; onActivated: Qt.quit() }

    Item {
        anchors.fill: parent
        LayoutMirroring.enabled: win.rightToLeft
        LayoutMirroring.childrenInherit: true

        ColumnLayout {
            anchors.fill: parent
            spacing: 0

            // Top bar: app title, status banner, and primary actions.
            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: 62
                color: theme.background

                RowLayout {
                    anchors.fill: parent
                    anchors.leftMargin: 20
                    anchors.rightMargin: 20
                    spacing: 12

                    ColumnLayout {
                        spacing: 1
                        Label {
                            text: "Stays"
                            font.pixelSize: 20
                            font.bold: true
                        }
                        Label {
                            text: qsTr("Sikkim Tours & Hotels")
                            font.pixelSize: 12
                            color: theme.colors.muted || theme.foreground
                        }
                    }

                    Rectangle {
                        visible: backend.statusKey !== ""
                        radius: Math.min(4, theme.radius)
                        color: backend.statusKey === "save_failed" || backend.statusKey === "import_empty"
                               ? theme.colors.red : theme.colors.selection
                        implicitWidth: statusBannerLabel.implicitWidth + 20
                        implicitHeight: 28

                        Label {
                            id: statusBannerLabel
                            objectName: "statusBanner"
                            anchors.centerIn: parent
                            text: win.bannerText(backend.statusKey)
                            color: backend.statusKey === "save_failed" || backend.statusKey === "import_empty"
                                   ? "black" : theme.foreground
                            font.pixelSize: 12
                            font.bold: true
                        }
                    }

                    Item { Layout.fillWidth: true }

                    Button {
                        id: newButton
                        objectName: "newButton"
                        highlighted: true
                        text: qsTr("New")
                        Material.roundedScale: theme.radius
                        focusPolicy: Qt.NoFocus
                        onClicked: bookingDialog.openNew(null)
                        contentItem: Label {
                            text: newButton.text
                            font: newButton.font
                            color: theme.accentForeground
                            horizontalAlignment: Text.AlignHCenter
                            verticalAlignment: Text.AlignVCenter
                        }
                    }

                    Button {
                        objectName: "importButton"
                        text: qsTr("Import Query")
                        Material.roundedScale: theme.radius
                        focusPolicy: Qt.NoFocus
                        onClicked: importDialog.openImport()
                    }

                    Button {
                        objectName: "hotelsButton"
                        text: qsTr("Hotels (%1)").arg(backend.savedHotels.length)
                        Material.roundedScale: theme.radius
                        focusPolicy: Qt.NoFocus
                        onClicked: hotelsDialog.open()
                    }

                    Button {
                        objectName: "helpButton"
                        flat: true
                        text: "?"
                        Material.roundedScale: theme.radius
                        focusPolicy: Qt.NoFocus
                        onClicked: help.open()
                    }
                }
            }

            Rectangle { Layout.fillWidth: true; Layout.preferredHeight: 1; color: theme.colors.selection }

            // Filter tabs + search input.
            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: 52
                color: theme.background

                RowLayout {
                    anchors.fill: parent
                    anchors.leftMargin: 16
                    anchors.rightMargin: 16
                    spacing: 6

                    Repeater {
                        model: [
                            { key: "all", label: qsTr("All"), count: backend.counts.all || 0 },
                            { key: "pending", label: qsTr("Pending"), count: backend.counts.pending || 0 },
                            { key: "confirmation_pending", label: qsTr("Confirmation Pending"), count: backend.counts.confirmation_pending || 0 },
                            { key: "room_not_available", label: qsTr("Room Not Available"), count: backend.counts.room_not_available || 0 },
                            { key: "tomorrow", label: qsTr("Tomorrow"), count: backend.counts.tomorrow || 0 },
                            { key: "confirmed", label: qsTr("Confirmed"), count: backend.counts.confirmed || 0 }
                        ]
                        delegate: Button {
                            id: filterTab
                            required property var modelData
                            readonly property bool active: backend.activeFilter === modelData.key
                            objectName: "filter_" + modelData.key
                            flat: !active
                            highlighted: active
                            Material.roundedScale: theme.radius
                            focusPolicy: Qt.NoFocus
                            text: modelData.label + " (" + modelData.count + ")"
                            onClicked: backend.setFilter(modelData.key)
                            contentItem: Label {
                                text: filterTab.text
                                font: filterTab.font
                                color: filterTab.active ? theme.accentForeground : theme.foreground
                                horizontalAlignment: Text.AlignHCenter
                                verticalAlignment: Text.AlignVCenter
                            }
                        }
                    }

                    Item { Layout.fillWidth: true }

                    TextField {
                        id: searchField
                        objectName: "searchField"
                        Layout.preferredWidth: 220
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Search guest or hotel (/)")
                        onTextChanged: backend.setSearchQuery(text)
                        Keys.onEscapePressed: {
                            if (text !== "")
                                text = ""
                            else
                                win.contentItem.forceActiveFocus()
                        }
                        Keys.onReturnPressed: win.contentItem.forceActiveFocus()
                    }
                }
            }

            Rectangle { Layout.fillWidth: true; Layout.preferredHeight: 1; color: theme.colors.selection }

            // Two-pane workspace: booking list on the left, details + WhatsApp query on the right.
            RowLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                spacing: 0

                Rectangle {
                    Layout.preferredWidth: 370
                    Layout.fillHeight: true
                    color: theme.colors.lighter_background || theme.background

                    ListView {
                        id: bookingList
                        objectName: "bookingList"
                        anchors.fill: parent
                        anchors.margins: 8
                        clip: true
                        spacing: 6
                        model: backend.bookings

                        delegate: Rectangle {
                            required property int index
                            required property var modelData
                            readonly property bool selected: modelData.id === backend.selectedId
                            width: ListView.view.width
                            height: 92
                            radius: theme.radius
                            color: selected ? theme.colors.selection : "transparent"
                            border.color: selected ? theme.accent : theme.colors.selection
                            border.width: selected ? 1 : 0

                            ColumnLayout {
                                anchors.fill: parent
                                anchors.margins: 10
                                spacing: 4

                                RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 8

                                    Label {
                                        Layout.fillWidth: true
                                        text: modelData.guestName || qsTr("Unnamed guest")
                                        font.bold: true
                                        font.pixelSize: 15
                                        elide: Text.ElideRight
                                    }

                                    Rectangle {
                                        radius: Math.min(4, theme.radius)
                                        color: win.statusColor(modelData.status)
                                        implicitWidth: rowBadge.implicitWidth + 12
                                        implicitHeight: 20

                                        Label {
                                            id: rowBadge
                                            anchors.centerIn: parent
                                            text: win.statusShortLabel(modelData.status)
                                            font.pixelSize: 11
                                            font.bold: true
                                            color: win.badgeForeground(win.statusColor(modelData.status))
                                        }
                                    }
                                }

                                Label {
                                    Layout.fillWidth: true
                                    text: [modelData.propertyName, modelData.city].filter(function(s) { return s !== "" }).join(" · ") || qsTr("No hotel selected")
                                    color: theme.colors.muted || theme.foreground
                                    font.pixelSize: 13
                                    elide: Text.ElideRight
                                }

                                RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 8

                                    Label {
                                        Layout.fillWidth: true
                                        text: modelData.checkInDate || modelData.checkOutDate
                                              ? (modelData.checkInDate || "?") + " → " + (modelData.checkOutDate || "?")
                                              : qsTr("Dates not set")
                                        font.pixelSize: 12
                                        color: theme.colors.muted || theme.foreground
                                        elide: Text.ElideRight
                                    }

                                    Rectangle {
                                        visible: (modelData.tomorrowRole || "") !== ""
                                        radius: Math.min(4, theme.radius)
                                        color: theme.colors.cyan || theme.accent
                                        implicitWidth: tmrLabel.implicitWidth + 10
                                        implicitHeight: 18

                                        Label {
                                            id: tmrLabel
                                            anchors.centerIn: parent
                                            text: qsTr("Tomorrow")
                                            font.pixelSize: 10
                                            font.bold: true
                                            color: win.badgeForeground(theme.colors.cyan || theme.accent)
                                        }
                                    }

                                    Label {
                                        visible: (modelData.rate || "") !== ""
                                        text: modelData.rate
                                        font.pixelSize: 12
                                        font.bold: true
                                        color: theme.accent
                                    }
                                }
                            }

                            MouseArea {
                                anchors.fill: parent
                                onClicked: backend.selectBooking(modelData.id)
                                onDoubleClicked: {
                                    backend.selectBooking(modelData.id)
                                    win.openSelectedEdit()
                                }
                            }
                        }
                    }

                    Label {
                        anchors.left: parent.left
                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        anchors.margins: 24
                        horizontalAlignment: Text.AlignHCenter
                        visible: bookingList.count === 0
                        wrapMode: Text.Wrap
                        color: theme.colors.muted || theme.foreground
                        text: backend.searchQuery !== "" || backend.activeFilter !== "all"
                              ? qsTr("No bookings match this view.")
                              : qsTr("No bookings yet. Press N to add or I to import a query.")
                    }
                }

                Rectangle { Layout.preferredWidth: 1; Layout.fillHeight: true; color: theme.colors.selection }

                // Detail pane.
                Item {
                    Layout.fillWidth: true
                    Layout.fillHeight: true

                    ColumnLayout {
                        anchors.centerIn: parent
                        spacing: 14
                        visible: !backend.hasSelected

                        Label {
                            Layout.alignment: Qt.AlignHCenter
                            text: qsTr("Select a booking or add a new one")
                            font.pixelSize: 18
                            color: theme.colors.muted || theme.foreground
                        }

                        RowLayout {
                            Layout.alignment: Qt.AlignHCenter
                            spacing: 12

                            Button {
                                id: emptyNewBtn
                                highlighted: true
                                text: qsTr("New Booking (N)")
                                Material.roundedScale: theme.radius
                                focusPolicy: Qt.NoFocus
                                onClicked: bookingDialog.openNew(null)
                                contentItem: Label {
                                    text: emptyNewBtn.text
                                    font: emptyNewBtn.font
                                    color: theme.accentForeground
                                    horizontalAlignment: Text.AlignHCenter
                                    verticalAlignment: Text.AlignVCenter
                                }
                            }

                            Button {
                                text: qsTr("Import Query (I)")
                                Material.roundedScale: theme.radius
                                focusPolicy: Qt.NoFocus
                                onClicked: importDialog.openImport()
                            }
                        }
                    }

                    ScrollView {
                        anchors.fill: parent
                        visible: backend.hasSelected
                        clip: true
                        contentWidth: availableWidth

                        ColumnLayout {
                            width: parent.width
                            spacing: 18

                            ColumnLayout {
                                Layout.fillWidth: true
                                Layout.margins: 24
                                spacing: 18

                                // Guest & Property Header + Actions.
                                RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 12

                                    ColumnLayout {
                                        Layout.fillWidth: true
                                        spacing: 4

                                        RowLayout {
                                            Layout.fillWidth: true
                                            spacing: 10

                                            Label {
                                                objectName: "detailGuestName"
                                                text: backend.selectedBooking.guestName || qsTr("Unnamed guest")
                                                font.pixelSize: 24
                                                font.bold: true
                                                elide: Text.ElideRight
                                            }

                                            Rectangle {
                                                visible: (backend.selectedBooking.tomorrowRole || "") !== ""
                                                radius: Math.min(4, theme.radius)
                                                color: theme.colors.cyan || theme.accent
                                                implicitWidth: detailTmrLabel.implicitWidth + 14
                                                implicitHeight: 24

                                                Label {
                                                    id: detailTmrLabel
                                                    anchors.centerIn: parent
                                                    text: win.tomorrowText(backend.selectedBooking.tomorrowRole || "")
                                                    font.pixelSize: 12
                                                    font.bold: true
                                                    color: win.badgeForeground(theme.colors.cyan || theme.accent)
                                                }
                                            }
                                        }

                                        Label {
                                            Layout.fillWidth: true
                                            objectName: "detailProperty"
                                            text: [backend.selectedBooking.propertyName, backend.selectedBooking.city]
                                                  .filter(function(s) { return s !== "" }).join(" · ") || qsTr("No hotel selected")
                                            font.pixelSize: 15
                                            color: theme.colors.muted || theme.foreground
                                            elide: Text.ElideRight
                                        }
                                    }

                                    Button {
                                        id: copyButton
                                        objectName: "copyQueryButton"
                                        highlighted: true
                                        text: qsTr("Copy Query (C)")
                                        Material.roundedScale: theme.radius
                                        focusPolicy: Qt.NoFocus
                                        onClicked: backend.copyQuery(backend.selectedId)
                                        contentItem: Label {
                                            text: copyButton.text
                                            font: copyButton.font
                                            color: theme.accentForeground
                                            horizontalAlignment: Text.AlignHCenter
                                            verticalAlignment: Text.AlignVCenter
                                        }
                                    }

                                    Button {
                                        objectName: "editButton"
                                        text: qsTr("Edit (E)")
                                        Material.roundedScale: theme.radius
                                        focusPolicy: Qt.NoFocus
                                        onClicked: win.openSelectedEdit()
                                    }

                                    Button {
                                        objectName: "deleteButton"
                                        flat: true
                                        text: qsTr("Delete")
                                        Material.roundedScale: theme.radius
                                        focusPolicy: Qt.NoFocus
                                        onClicked: deleteDialog.open()
                                    }
                                }

                                // Quick status bar.
                                RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 8

                                    Label {
                                        text: qsTr("Status:")
                                        color: theme.colors.muted || theme.foreground
                                        font.bold: true
                                    }

                                    Repeater {
                                        model: ["pending", "confirmation_pending", "room_not_available", "confirmed"]
                                        delegate: Button {
                                            id: statusBtn
                                            required property string modelData
                                            readonly property bool current: backend.selectedBooking.status === modelData
                                            objectName: "setStatus_" + modelData
                                            flat: !current
                                            highlighted: current
                                            Material.roundedScale: Math.min(4, theme.radius)
                                            focusPolicy: Qt.NoFocus
                                            text: win.statusLabel(modelData)
                                            onClicked: backend.setBookingStatus(backend.selectedId, modelData)
                                            contentItem: Label {
                                                text: statusBtn.text
                                                font: statusBtn.font
                                                color: statusBtn.current ? theme.accentForeground : theme.foreground
                                                horizontalAlignment: Text.AlignHCenter
                                                verticalAlignment: Text.AlignVCenter
                                            }
                                        }
                                    }
                                }

                                // Stay details card.
                                Rectangle {
                                    Layout.fillWidth: true
                                    implicitHeight: stayGrid.implicitHeight + 28
                                    radius: theme.radius
                                    color: "transparent"
                                    border.color: theme.colors.selection

                                    GridLayout {
                                        id: stayGrid
                                        anchors.fill: parent
                                        anchors.margins: 14
                                        columns: 2
                                        columnSpacing: 24
                                        rowSpacing: 10

                                        ColumnLayout {
                                            Layout.fillWidth: true
                                            spacing: 2
                                            Label { text: qsTr("Check-in / Check-out"); font.pixelSize: 12; color: theme.colors.muted || theme.foreground }
                                            Label {
                                                Layout.fillWidth: true
                                                wrapMode: Text.Wrap
                                                text: (backend.selectedBooking.checkInDate || "—") + "  →  " + (backend.selectedBooking.checkOutDate || "—")
                                                font.bold: true
                                            }
                                        }

                                        ColumnLayout {
                                            Layout.fillWidth: true
                                            spacing: 2
                                            Label { text: qsTr("Re Check-in / Re Check-out"); font.pixelSize: 12; color: theme.colors.muted || theme.foreground }
                                            Label {
                                                Layout.fillWidth: true
                                                wrapMode: Text.Wrap
                                                text: (backend.selectedBooking.reCheckInDate || backend.selectedBooking.reCheckOutDate)
                                                      ? (backend.selectedBooking.reCheckInDate || "—") + "  →  " + (backend.selectedBooking.reCheckOutDate || "—")
                                                      : "—"
                                            }
                                        }

                                        ColumnLayout {
                                            Layout.fillWidth: true
                                            spacing: 2
                                            Label { text: qsTr("Room Type & Requirement"); font.pixelSize: 12; color: theme.colors.muted || theme.foreground }
                                            Label {
                                                Layout.fillWidth: true
                                                wrapMode: Text.Wrap
                                                text: [backend.selectedBooking.roomType, backend.selectedBooking.roomRequirement]
                                                      .filter(function(s) { return s !== "" }).join(" · ") || "—"
                                            }
                                        }

                                        ColumnLayout {
                                            Layout.fillWidth: true
                                            spacing: 2
                                            Label { text: qsTr("Meal Plan · Pax · Nights"); font.pixelSize: 12; color: theme.colors.muted || theme.foreground }
                                            Label {
                                                Layout.fillWidth: true
                                                wrapMode: Text.Wrap
                                                text: [
                                                    backend.selectedBooking.mealPlan || "—",
                                                    backend.selectedBooking.totalPax ? qsTr("Pax: %1").arg(backend.selectedBooking.totalPax) : "",
                                                    backend.selectedBooking.totalAdults ? qsTr("Adults: %1").arg(backend.selectedBooking.totalAdults) : "",
                                                    backend.selectedBooking.totalNights ? qsTr("%1 Nights").arg(backend.selectedBooking.totalNights) : ""
                                                ].filter(function(s) { return s !== "" }).join("  ·  ")
                                            }
                                        }
                                    }
                                }

                                // Rate & Advance Payment card.
                                Rectangle {
                                    Layout.fillWidth: true
                                    implicitHeight: rateCardCol.implicitHeight + 28
                                    radius: theme.radius
                                    color: "transparent"
                                    border.color: theme.colors.selection

                                    ColumnLayout {
                                        id: rateCardCol
                                        anchors.fill: parent
                                        anchors.margins: 14
                                        spacing: 10

                                        Label {
                                            text: qsTr("Rate & Advance Payment")
                                            font.bold: true
                                            font.pixelSize: 14
                                        }

                                        RowLayout {
                                            Layout.fillWidth: true
                                            spacing: 24

                                            ColumnLayout {
                                                Layout.fillWidth: true
                                                spacing: 2
                                                Label { text: qsTr("Rate"); font.pixelSize: 12; color: theme.colors.muted || theme.foreground }
                                                Label {
                                                    objectName: "detailRate"
                                                    Layout.fillWidth: true
                                                    wrapMode: Text.Wrap
                                                    text: backend.selectedBooking.rate || qsTr("Not set")
                                                    font.bold: (backend.selectedBooking.rate || "") !== ""
                                                }
                                            }

                                            ColumnLayout {
                                                Layout.fillWidth: true
                                                spacing: 4
                                                Label { text: qsTr("Advance Payment"); font.pixelSize: 12; color: theme.colors.muted || theme.foreground }
                                                RowLayout {
                                                    spacing: 8
                                                    Rectangle {
                                                        radius: Math.min(4, theme.radius)
                                                        color: backend.selectedBooking.advanceRequired
                                                               ? (backend.selectedBooking.advancePaid ? theme.colors.green : (theme.colors.orange || theme.colors.yellow))
                                                               : theme.colors.selection
                                                        implicitWidth: advBadge.implicitWidth + 14
                                                        implicitHeight: 24

                                                        Label {
                                                            id: advBadge
                                                            objectName: "detailAdvanceBadge"
                                                            anchors.centerIn: parent
                                                            text: !backend.selectedBooking.advanceRequired
                                                                  ? qsTr("Not Required")
                                                                  : (backend.selectedBooking.advancePaid ? qsTr("Required · Paid") : qsTr("Required · Pending"))
                                                            font.pixelSize: 12
                                                            font.bold: true
                                                            color: backend.selectedBooking.advanceRequired
                                                                   ? win.badgeForeground(backend.selectedBooking.advancePaid ? theme.colors.green : (theme.colors.orange || theme.colors.yellow))
                                                                   : theme.foreground
                                                        }
                                                    }

                                                    Label {
                                                        visible: !!backend.selectedBooking.advanceRequired && (backend.selectedBooking.advanceAmount || "") !== ""
                                                        text: backend.selectedBooking.advanceAmount || ""
                                                        font.bold: true
                                                    }

                                                    Button {
                                                        visible: !!backend.selectedBooking.advanceRequired
                                                        flat: true
                                                        Material.roundedScale: theme.radius
                                                        focusPolicy: Qt.NoFocus
                                                        text: backend.selectedBooking.advancePaid ? qsTr("Mark Unpaid") : qsTr("Mark Paid")
                                                        onClicked: backend.setAdvancePaid(backend.selectedId, !backend.selectedBooking.advancePaid)
                                                    }
                                                }
                                            }
                                        }

                                        Label {
                                            visible: (backend.selectedBooking.notes || "") !== ""
                                            Layout.fillWidth: true
                                            wrapMode: Text.Wrap
                                            text: qsTr("Notes: %1").arg(backend.selectedBooking.notes || "")
                                            color: theme.colors.muted || theme.foreground
                                        }
                                    }
                                }

                                // WhatsApp Query preview card.
                                Rectangle {
                                    Layout.fillWidth: true
                                    implicitHeight: queryCardCol.implicitHeight + 28
                                    radius: theme.radius
                                    color: "transparent"
                                    border.color: theme.colors.selection

                                    ColumnLayout {
                                        id: queryCardCol
                                        anchors.fill: parent
                                        anchors.margins: 14
                                        spacing: 8

                                        RowLayout {
                                            Layout.fillWidth: true
                                            Label {
                                                Layout.fillWidth: true
                                                text: qsTr("WhatsApp Booking Query")
                                                font.bold: true
                                                font.pixelSize: 14
                                            }
                                            Button {
                                                flat: true
                                                text: qsTr("Copy")
                                                Material.roundedScale: theme.radius
                                                focusPolicy: Qt.NoFocus
                                                onClicked: backend.copyQuery(backend.selectedId)
                                            }
                                        }

                                        Label {
                                            objectName: "queryPreview"
                                            Layout.fillWidth: true
                                            wrapMode: Text.Wrap
                                            font.family: "monospace"
                                            font.pixelSize: 13
                                            text: backend.selectedBooking.formattedQuery || ""
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    BookingDialog {
        id: bookingDialog
        rightToLeft: win.rightToLeft
        maxDialogWidth: win.width - 64
        maxDialogHeight: win.height - 64
        onSubmitted: function(fields) { backend.saveBooking(fields) }
    }

    ImportDialog {
        id: importDialog
        rightToLeft: win.rightToLeft
        maxDialogWidth: win.width - 64
        maxDialogHeight: win.height - 64
        onImportedText: function(text) { backend.importQueryText(text) }
    }

    HotelsDialog {
        id: hotelsDialog
        rightToLeft: win.rightToLeft
        maxDialogWidth: win.width - 64
        maxDialogHeight: win.height - 64
        onUseHotel: function(hotel) { win.openHotelPrefill(hotel) }
    }

    Dialog {
        id: deleteDialog
        objectName: "deleteDialog"
        anchors.centerIn: Overlay.overlay
        modal: true
        focus: true
        padding: 20
        Material.roundedScale: theme.radius
        background: Rectangle {
            color: theme.background
            border.color: theme.colors.selection
            radius: theme.radius
        }

        ColumnLayout {
            implicitWidth: 380
            spacing: 16
            LayoutMirroring.enabled: win.rightToLeft
            LayoutMirroring.childrenInherit: true

            Label {
                Layout.fillWidth: true
                wrapMode: Text.Wrap
                font.pixelSize: 16
                font.bold: true
                text: qsTr("Delete booking for %1?").arg(backend.selectedBooking.guestName || qsTr("Unnamed guest"))
            }

            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                Item { Layout.fillWidth: true }
                Button {
                    flat: true
                    text: qsTr("Cancel")
                    Material.roundedScale: theme.radius
                    onClicked: deleteDialog.close()
                }
                Button {
                    id: confirmDeleteBtn
                    objectName: "confirmDeleteButton"
                    highlighted: true
                    text: qsTr("Delete")
                    Material.roundedScale: theme.radius
                    onClicked: {
                        backend.deleteBooking(backend.selectedId)
                        deleteDialog.close()
                    }
                    contentItem: Label {
                        text: confirmDeleteBtn.text
                        font: confirmDeleteBtn.font
                        color: theme.accentForeground
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                    }
                }
            }
        }
    }

    Popup {
        id: help
        objectName: "help"
        anchors.centerIn: Overlay.overlay
        modal: true
        focus: true
        padding: 24
        background: Rectangle {
            color: theme.background
            border.color: theme.colors.selection
            radius: theme.radius
        }

        ColumnLayout {
            spacing: 8
            LayoutMirroring.enabled: win.rightToLeft
            LayoutMirroring.childrenInherit: true

            Label {
                text: qsTr("Keyboard Shortcuts")
                font.pixelSize: 18
                font.bold: true
            }

            Repeater {
                model: [
                    { keys: "N", action: qsTr("New booking") },
                    { keys: "I", action: qsTr("Import WhatsApp query") },
                    { keys: "E", action: qsTr("Edit selected booking") },
                    { keys: "C", action: qsTr("Copy WhatsApp query") },
                    { keys: "H", action: qsTr("Saved hotels") },
                    { keys: "1–6", action: qsTr("Switch status filter") },
                    { keys: "/", action: qsTr("Search bookings") },
                    { keys: "Up / Down", action: qsTr("Select booking") },
                    { keys: "Delete", action: qsTr("Delete booking") },
                    { keys: "?", action: qsTr("Show or hide the shortcuts") },
                    { keys: "Q", action: qsTr("Quit") }
                ]
                delegate: RowLayout {
                    required property var modelData
                    spacing: 24

                    Label {
                        Layout.preferredWidth: 96
                        text: modelData.keys
                        color: theme.accent
                        font.bold: true
                    }
                    Label { text: modelData.action }
                }
            }
        }
    }
}
