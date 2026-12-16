# Stays

Hotel booking and WhatsApp query manager for **Sikkim Tours and Hotels**.

## Features

- Track bookings across **Pending**, **Confirmation Pending**, **Room Not Available**, **Confirmed**, and **Tomorrow** (check-ins & check-outs).
- Import pasted WhatsApp booking queries in your standard `Guest Name / Property Name / Check-in Date / Re Check-in Date` format.
- Copy any booking back to the clipboard in the exact WhatsApp query format with one key press.
- Track **Rate**, whether **Advance Payment** is required, advance amount, and paid status.
- Automatically remembers previously used hotels (city, room type, meal plan, last rate, advance requirement) for quick reuse.
- Follows Omarchy themes (light & dark), corner rounding, and languages live.

## Shortcuts

| Key | Action |
| --- | --- |
| `N` | New booking |
| `I` | Import WhatsApp query |
| `E` | Edit selected booking |
| `C` | Copy WhatsApp query to clipboard |
| `H` | Open saved hotels |
| `1`–`6` | Switch filter (`All`, `Pending`, `Confirmation Pending`, `Room Not Available`, `Tomorrow`, `Confirmed`) |
| `/` | Search bookings |
| `Up` / `Down` | Select booking |
| `Delete` | Delete selected booking |
| `?` | Show or hide shortcuts |
| `Q` | Quit |

## Build & Test

```sh
./bin/build
./bin/test
cmake --install build --prefix ~/.local
```
