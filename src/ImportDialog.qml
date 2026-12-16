import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

Dialog {
    id: root
    objectName: "importDialog"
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
    property int maxDialogWidth: 620
    property int maxDialogHeight: 540
    width: Math.min(600, maxDialogWidth)
    height: Math.min(480, maxDialogHeight)
    property var parsedPreview: ({})

    signal importedText(string text)

    function openImport() {
        importArea.text = ""
        parsedPreview = ({})
        open()
        importArea.forceActiveFocus()
    }

    function updatePreview() {
        parsedPreview = backend.parseQueryText(importArea.text)
    }

    ColumnLayout {
        anchors.fill: parent
        spacing: 12
        LayoutMirroring.enabled: root.rightToLeft
        LayoutMirroring.childrenInherit: true

        Label {
            Layout.fillWidth: true
            text: qsTr("Import WhatsApp Booking Query")
            font.pixelSize: 20
            font.bold: true
        }

        Label {
            Layout.fillWidth: true
            text: qsTr("Paste a query in Guest Name / Property Name / Check-in Date format:")
            color: theme.colors.muted || theme.foreground
            wrapMode: Text.Wrap
        }

        ScrollView {
            id: importScroll
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.minimumHeight: 200
            clip: true
            contentWidth: availableWidth

            TextArea {
                id: importArea
                objectName: "importArea"
                width: importScroll.availableWidth
                height: Math.max(importScroll.availableHeight, contentHeight + 24)
                wrapMode: TextArea.Wrap
                Material.roundedScale: theme.radius
                placeholderText: qsTr("Paste WhatsApp booking query here...")
                onTextChanged: root.updatePreview()
            }
        }

        Rectangle {
            Layout.fillWidth: true
            implicitHeight: previewCol.implicitHeight + 16
            radius: theme.radius
            color: "transparent"
            border.color: theme.colors.selection
            visible: (root.parsedPreview.guestName || "") !== ""
                  || (root.parsedPreview.propertyName || "") !== ""
                  || (root.parsedPreview.checkInDate || "") !== ""

            ColumnLayout {
                id: previewCol
                anchors.fill: parent
                anchors.margins: 8
                spacing: 4

                Label {
                    Layout.fillWidth: true
                    text: qsTr("Detected: %1 · %2").arg(root.parsedPreview.guestName || qsTr("Unnamed guest")).arg(root.parsedPreview.propertyName || qsTr("No hotel"))
                    font.bold: true
                    elide: Text.ElideRight
                }

                Label {
                    Layout.fillWidth: true
                    text: qsTr("%1  |  %2 → %3  |  %4").arg(root.parsedPreview.city || "—").arg(root.parsedPreview.checkInDate || "—").arg(root.parsedPreview.checkOutDate || "—").arg(root.parsedPreview.roomType || root.parsedPreview.roomRequirement || "—")
                    color: theme.colors.muted || theme.foreground
                    elide: Text.ElideRight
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
                id: importConfirmButton
                objectName: "importConfirmButton"
                highlighted: true
                text: qsTr("Import Booking")
                Material.roundedScale: theme.radius
                onClicked: {
                    root.importedText(importArea.text)
                    root.close()
                }
                contentItem: Label {
                    text: importConfirmButton.text
                    font: importConfirmButton.font
                    color: theme.accentForeground
                    horizontalAlignment: Text.AlignHCenter
                    verticalAlignment: Text.AlignVCenter
                }
            }
        }
    }
}
