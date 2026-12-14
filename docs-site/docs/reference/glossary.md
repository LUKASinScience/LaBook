# Glossary

**Activity**
:   One piece of work inside an experiment, such as a PCR or a purification.
    It has a type, a date, optional start/end times, fields, notes and files.
    Stored inside the experiment.

**Bench log**
:   Quick timestamped notes. See [Bench Log](bench-log.md).

**Booking**
:   A time slot reserved on a device. See [Booking](booking.md).

**Entry / Experiment**
:   One lab-book record in a project. The interface says *experiment*; the
    database and API say *entry*.

**Host / Client**
:   The two roles in [Shared Inventory](../how-to/lab-share.md). The host holds
    the inventory data; clients read and write it over the network.

**Inbox**
:   A holding area for photos, audio and notes captured on the phone, to be
    filed into an experiment later.

**LAN**
:   Your local network, for example the same Wi-Fi. See
    [Local vs LAN Mode](../explanation/local-vs-lan.md).

**Planned**
:   An activity or experiment that is scheduled but not done. Shown in amber on
    the calendar.

**Project**
:   The top-level container for experiments, samples, devices and more.

**Protocol**
:   A written procedure (SOP) that you can link to experiments and activities.

**Sample**
:   A physical sample you track, with a storage location, status and optional
    parent sample.

**Sign off (lock)**
:   Freezes an experiment and stores a SHA-256 hash of its content. It cannot
    be undone. A locked experiment cannot be edited or deleted, and cannot
    receive moved activities or inbox items.

**Stock solution**
:   A prepared solution tracked next to the inventory.
