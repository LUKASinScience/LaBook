# Booking

![Devices and bookings](../assets/screenshots/devices.png)

The **Devices** tab (Inventory group) books shared equipment.

## Devices

Add a device with a name and optional notes. Deleting a device also deletes
all of its bookings.

## Bookings

A booking has a device, a start, an end, a title (for example who is using it)
and an optional experiment link.

- The end must be after the start.
- Two bookings on the same device may not overlap. LaBook refuses the second
  one with a conflict error that names the existing booking.
- Back-to-back bookings (one ends exactly when the next starts) are allowed.

Devices and bookings belong to a project.
