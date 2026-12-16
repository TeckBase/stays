import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

Dialog {
    id: root
    objectName: "hotelsDialog"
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
    property int maxDialogHeight: 520
    width: Math.min(600, maxDialogWidth)
    height: Math.min(460, maxDialogHeight)

    signal useHotel(var hotel)

    ColumnLayout {
        anchors.fill: parent
        spacing: 12
        LayoutMirroring.enabled: root.rightToLeft
        LayoutMirroring.childrenInherit: true

        RowLayout {
            Layout.fillWidth: true

            Label {
                Layout.fillWidth: true
                text: qsTr("Saved Hotels")
                font.pixelSize: 20
                font.bold: true
            }

            Label {
                text: qsTr("%Ln hotels", "", backend.savedHotels.length)
                color: theme.colors.muted || theme.foreground
            }
        }

        Item {
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.minimumHeight: 240

            ListView {
                id: hotelList
                anchors.fill: parent
                clip: true
                spacing: 6
                model: backend.savedHotels
                delegate: Rectangle {
                    required property var modelData
                    width: ListView.view.width
                    height: 68
                    radius: theme.radius
                    color: "transparent"
                    border.color: theme.colors.selection

                    RowLayout {
                        anchors.fill: parent
                        anchors.margins: 10
                        spacing: 10

                        ColumnLayout {
                            Layout.fillWidth: true
                            spacing: 2

                            Label {
                                Layout.fillWidth: true
                                text: modelData.city ? modelData.propertyName + " · " + modelData.city : modelData.propertyName
                                font.bold: true
                                elide: Text.ElideRight
                            }

                            Label {
                                Layout.fillWidth: true
                                text: [
                                    modelData.defaultRoomType || "",
                                    modelData.defaultMealPlan || "",
                                    modelData.lastRate || "",
                                    modelData.advanceRequired ? qsTr("Advance Required") : ""
                                ].filter(function(s) { return s !== "" }).join("  ·  ")
                                color: theme.colors.muted || theme.foreground
                                font.pixelSize: 12
                                elide: Text.ElideRight
                            }
                        }

                        Button {
                            text: qsTr("Use")
                            flat: true
                            Material.roundedScale: theme.radius
                            onClicked: {
                                root.close()
                                root.useHotel(modelData)
                            }
                        }

                        Button {
                            text: qsTr("Remove")
                            flat: true
                            Material.roundedScale: theme.radius
                            onClicked: backend.removeSavedHotel(modelData.propertyName)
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
                visible: hotelList.count === 0
                text: qsTr("Hotels you add to bookings are saved here automatically.")
                color: theme.colors.muted || theme.foreground
                wrapMode: Text.Wrap
            }
        }

        RowLayout {
            Layout.fillWidth: true
            Item { Layout.fillWidth: true }
            Button {
                flat: true
                text: qsTr("Close")
                Material.roundedScale: theme.radius
                onClicked: root.close()
            }
        }
    }
}
