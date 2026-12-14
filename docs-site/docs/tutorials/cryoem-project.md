# A cryo-EM project

![Cryo-EM tour: grids, provenance RELION, RELION jobs](../assets/tours/cryo-em.gif)

## Goal

Document a cryo-EM workflow: grid preparation, grid box storage, data collection and processing.

## Prerequisites

- A project and experiment ([first experiment](first-experiment.md)).
- The **Structural Biology / Cryo-EM** discipline pack, which provides the Cryo-EM activity types (see [Disciplines](../guide/disciplines.md)).

## Steps

1. In an experiment click **+ Add activity**, choose the category **Cryo-EM** and the activity **Cryo-EM Sample Preparation**. Fill in **Grid Type**, **Instrument (vitrification)**, **Blot Time (s)**, **Humidity (%)**, **Temperature (°C) (vitrification)** and **Grid Storage**, then click **Add activity**.
2. Open the **Cryo-EM** group at the top and choose **Grids**.
3. Click **New box**. Enter a **Box name** (required) and optionally **Puck**, **Owner** and **Notes**, then click **Add box**. Each box has four slots.
4. Click the box in the table, then click a slot card. In the slot dialog enter **Sample name**, **Grid type**, **Glow discharge**, **Freezing instrument** and **Freezing settings**, then click **Save**.
5. After screening, open the slot again and tick **Screened**. When data exist, tick **Data acquired** and fill in **Acquisition date**, **Data location** and **Data name**. Tick **Discarded** for grids you no longer use.
6. Back in the experiment add the activity **Cryo-EM** → **Cryo-EM Data Collection** with **Microscope**, **Voltage (kV)**, **Detector**, **Total Micrographs**, **Pixel Size (Å)**, **Total Dose (e⁻/Å²)** and **SSD Path**.
7. Add a processing activity from **Processing / In-situ**, for example **Cryo-EM Data Processing** (fields include **Software (processing)**, **Particles Picked**, **Final Resolution (Å)**) or **Relion 5**.
8. For RELION projects the **Provenance RELION** tab (also in the **Cryo-EM** group) holds a provenance record and a Methods draft.

## Result

An experiment that follows the sample from grid preparation to processing, and a grid box record that shows which grids were screened or used for data.

## Next steps

- [Computational Work & Samples](../guide/computational-work.md)
- [Lab Memory & Provenance](../guide/lab-memory-provenance.md)
- [Experiments & Activities](../guide/experiments-activities.md)
