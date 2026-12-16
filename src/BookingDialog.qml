import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

Dialog {
    id: root
    objectName: "bookingDialog"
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

    property bool rightToLeft: false
    property int maxDialogWidth: 720
    property int maxDialogHeight: 620
    width: Math.min(680, maxDialogWidth)
    height: Math.min(580, maxDialogHeight)
    property string editingId: ""
    property bool nightsManuallyEdited: false
    property var hotelMatches: []

    signal submitted(var fields)

    function openNew(prefill) {
        editingId = ""
        nightsManuallyEdited = false
        var data = prefill || {}
        guestField.text = data.guestName || ""
        propertyField.text = data.propertyName || ""
        cityField.text = data.city || ""
        mealPlanField.text = data.mealPlan || ""
        roomTypeField.text = data.roomType || ""
        roomReqField.text = data.roomRequirement || ""
        totalPaxField.text = data.totalPax || ""
        totalAdultsField.text = data.totalAdults || ""
        totalNightsField.text = data.totalNights || ""
        checkInField.text = data.checkInDate || ""
        checkOutField.text = data.checkOutDate || ""
        reCheckInField.text = data.reCheckInDate || ""
        reCheckOutField.text = data.reCheckOutDate || ""
        rateField.text = data.rate || ""
        advanceSwitch.checked = !!data.advanceRequired
        advanceAmountField.text = data.advanceAmount || ""
        advancePaidCheck.checked = !!data.advancePaid
        notesField.text = data.notes || ""
        statusCombo.currentIndex = statusIndexFor(data.status || "pending")
        refreshHotelMatches()
        open()
        guestField.forceActiveFocus()
    }

    function openEdit(booking) {
        editingId = booking.id || ""
        nightsManuallyEdited = (booking.totalNights || "") !== ""
        guestField.text = booking.guestName || ""
        propertyField.text = booking.propertyName || ""
        cityField.text = booking.city || ""
        mealPlanField.text = booking.mealPlan || ""
        roomTypeField.text = booking.roomType || ""
        roomReqField.text = booking.roomRequirement || ""
        totalPaxField.text = booking.totalPax || ""
        totalAdultsField.text = booking.totalAdults || ""
        totalNightsField.text = booking.totalNights || ""
        checkInField.text = booking.checkInDate || ""
        checkOutField.text = booking.checkOutDate || ""
        reCheckInField.text = booking.reCheckInDate || ""
        reCheckOutField.text = booking.reCheckOutDate || ""
        rateField.text = booking.rate || ""
        advanceSwitch.checked = !!booking.advanceRequired
        advanceAmountField.text = booking.advanceAmount || ""
        advancePaidCheck.checked = !!booking.advancePaid
        notesField.text = booking.notes || ""
        statusCombo.currentIndex = statusIndexFor(booking.status || "pending")
        hotelMatches = []
        open()
        guestField.forceActiveFocus()
    }

    function statusIndexFor(code) {
        if (code === "confirmation_pending") return 1
        if (code === "room_not_available") return 2
        if (code === "confirmed") return 3
        return 0
    }

    function selectedStatusCode() {
        var codes = ["pending", "confirmation_pending", "room_not_available", "confirmed"]
        return codes[Math.max(0, statusCombo.currentIndex)]
    }

    function refreshHotelMatches() {
        hotelMatches = backend.matchingHotels(propertyField.text)
    }

    function applyHotel(hotel) {
        propertyField.text = hotel.propertyName || ""
        if ((hotel.city || "") !== "")
            cityField.text = hotel.city
        if (roomTypeField.text.trim() === "" && (hotel.defaultRoomType || "") !== "")
            roomTypeField.text = hotel.defaultRoomType
        if (mealPlanField.text.trim() === "" && (hotel.defaultMealPlan || "") !== "")
            mealPlanField.text = hotel.defaultMealPlan
        if (rateField.text.trim() === "" && (hotel.lastRate || "") !== "")
            rateField.text = hotel.lastRate
        if (!advanceSwitch.checked && hotel.advanceRequired)
            advanceSwitch.checked = true
        hotelMatches = []
    }

    function updateComputedNights() {
        if (nightsManuallyEdited)
            return
        var n = backend.calculateNights(checkInField.text, checkOutField.text)
        if (n !== "")
            totalNightsField.text = n
    }

    function submitForm() {
        submitted({
            id: editingId,
            guestName: guestField.text,
            propertyName: propertyField.text,
            city: cityField.text,
            mealPlan: mealPlanField.text,
            totalPax: totalPaxField.text,
            totalAdults: totalAdultsField.text,
            totalNights: totalNightsField.text,
            roomRequirement: roomReqField.text,
            roomType: roomTypeField.text,
            checkInDate: checkInField.text,
            checkOutDate: checkOutField.text,
            reCheckInDate: reCheckInField.text,
            reCheckOutDate: reCheckOutField.text,
            status: selectedStatusCode(),
            rate: rateField.text,
            advanceRequired: advanceSwitch.checked,
            advanceAmount: advanceAmountField.text,
            advancePaid: advanceSwitch.checked && advancePaidCheck.checked,
            notes: notesField.text
        })
        close()
    }

    ColumnLayout {
        anchors.fill: parent
        spacing: 12
        LayoutMirroring.enabled: root.rightToLeft
        LayoutMirroring.childrenInherit: true

        RowLayout {
            Layout.fillWidth: true
            spacing: 12

            Label {
                Layout.fillWidth: true
                text: root.editingId === "" ? qsTr("New Booking") : qsTr("Edit Booking")
                font.pixelSize: 20
                font.bold: true
            }

            ComboBox {
                id: statusCombo
                objectName: "statusCombo"
                Layout.preferredWidth: 210
                Material.roundedScale: theme.radius
                model: [
                    qsTr("Pending"),
                    qsTr("Confirmation Pending"),
                    qsTr("Room Not Available"),
                    qsTr("Confirmed")
                ]
            }
        }

        ScrollView {
            id: formScroll
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true
            contentWidth: availableWidth

            ColumnLayout {
                width: formScroll.availableWidth
                spacing: 10

                Item { Layout.preferredHeight: 6 }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12

                    TextField {
                        id: guestField
                        objectName: "guestField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Guest Name")
                    }

                    TextField {
                        id: cityField
                        objectName: "cityField"
                        Layout.preferredWidth: 210
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("City")
                    }
                }

                TextField {
                    id: propertyField
                    objectName: "propertyField"
                    Layout.fillWidth: true
                    Material.roundedScale: theme.radius
                    placeholderText: qsTr("Property Name")
                    onTextEdited: root.refreshHotelMatches()
                }

                Flow {
                    Layout.fillWidth: true
                    spacing: 6
                    visible: root.hotelMatches.length > 0

                    Label {
                        text: qsTr("Saved hotels:")
                        color: theme.colors.muted || theme.foreground
                        font.pixelSize: 12
                        height: 26
                        verticalAlignment: Text.AlignVCenter
                    }

                    Repeater {
                        model: root.hotelMatches
                        delegate: Button {
                            required property var modelData
                            flat: true
                            implicitHeight: 26
                            leftPadding: 8
                            rightPadding: 8
                            topPadding: 0
                            bottomPadding: 0
                            Material.roundedScale: Math.min(4, theme.radius)
                            text: modelData.city ? modelData.propertyName + " · " + modelData.city : modelData.propertyName
                            font.pixelSize: 12
                            onClicked: root.applyHotel(modelData)
                        }
                    }
                }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12

                    TextField {
                        id: roomTypeField
                        objectName: "roomTypeField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Room Type (e.g. Deluxe)")
                    }

                    TextField {
                        id: roomReqField
                        objectName: "roomReqField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Room Requirement (e.g. 1 Double, 1 Triple)")
                    }
                }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12

                    TextField {
                        id: mealPlanField
                        objectName: "mealPlanField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Meal Plan (EP / CP / MAP / AP)")
                    }

                    Repeater {
                        model: ["EP", "CP", "MAP", "AP"]
                        delegate: Button {
                            required property string modelData
                            flat: true
                            implicitHeight: 32
                            leftPadding: 8
                            rightPadding: 8
                            Material.roundedScale: Math.min(4, theme.radius)
                            text: modelData
                            onClicked: mealPlanField.text = modelData
                        }
                    }
                }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12

                    TextField {
                        id: totalPaxField
                        objectName: "totalPaxField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Total Pax (Adults)")
                    }

                    TextField {
                        id: totalAdultsField
                        objectName: "totalAdultsField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Total Adults")
                    }

                    TextField {
                        id: totalNightsField
                        objectName: "totalNightsField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Total Nights")
                        onTextEdited: root.nightsManuallyEdited = text.trim() !== ""
                    }
                }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12

                    TextField {
                        id: checkInField
                        objectName: "checkInField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Check-in Date (e.g. 18 Dec 2026)")
                        onTextChanged: root.updateComputedNights()
                    }

                    TextField {
                        id: checkOutField
                        objectName: "checkOutField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Check-out Date (e.g. 21 Dec 2026)")
                        onTextChanged: root.updateComputedNights()
                    }
                }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 12

                    TextField {
                        id: reCheckInField
                        objectName: "reCheckInField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Re Check-in Date (optional)")
                    }

                    TextField {
                        id: reCheckOutField
                        objectName: "reCheckOutField"
                        Layout.fillWidth: true
                        Material.roundedScale: theme.radius
                        placeholderText: qsTr("Re Check-out Date (optional)")
                    }
                }

                Rectangle {
                    Layout.fillWidth: true
                    implicitHeight: rateLayout.implicitHeight + 20
                    radius: theme.radius
                    color: "transparent"
                    border.color: theme.colors.selection

                    ColumnLayout {
                        id: rateLayout
                        anchors.fill: parent
                        anchors.margins: 10
                        spacing: 8

                        Label {
                            text: qsTr("Rate & Advance Payment")
                            font.bold: true
                            font.pixelSize: 13
                            color: theme.colors.muted || theme.foreground
                        }

                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 12

                            TextField {
                                id: rateField
                                objectName: "rateField"
                                Layout.fillWidth: true
                                Material.roundedScale: theme.radius
                                placeholderText: qsTr("Rate (e.g. ₹4,500 / night)")
                            }

                            Switch {
                                id: advanceSwitch
                                objectName: "advanceSwitch"
                                text: qsTr("Advance Required")
                            }
                        }

                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 12
                            visible: advanceSwitch.checked

                            TextField {
                                id: advanceAmountField
                                objectName: "advanceAmountField"
                                Layout.fillWidth: true
                                Material.roundedScale: theme.radius
                                placeholderText: qsTr("Advance Amount (e.g. 50% or ₹5,000)")
                            }

                            CheckBox {
                                id: advancePaidCheck
                                objectName: "advancePaidCheck"
                                text: qsTr("Advance Paid")
                            }
                        }
                    }
                }

                TextField {
                    id: notesField
                    objectName: "notesField"
                    Layout.fillWidth: true
                    Material.roundedScale: theme.radius
                    placeholderText: qsTr("Notes / Vendor Contact (optional)")
                }
            }
        }

        RowLayout {
            Layout.fillWidth: true
            spacing: 10

            Item { Layout.fillWidth: true }

            Button {
                flat: true
                text: qsTr("Cancel")
                Material.roundedScale: theme.radius
                onClicked: root.close()
            }

            Button {
                id: saveButton
                objectName: "saveBookingButton"
                highlighted: true
                text: qsTr("Save Booking")
                Material.roundedScale: theme.radius
                onClicked: root.submitForm()
                contentItem: Label {
                    text: saveButton.text
                    font: saveButton.font
                    color: theme.accentForeground
                    horizontalAlignment: Text.AlignHCenter
                    verticalAlignment: Text.AlignVCenter
                }
            }
        }
    }
}
