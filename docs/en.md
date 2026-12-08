# Decent Espresso

## Overview

This integration brings your **Decent Espresso machine** (DE1, DE1+, DE1Pro, DE1XL, DE1XXL…) into Gladys. It follows the machine live (status, group and steam temperatures, pressure, scale, water tank, loaded profile), keeps the last shot (yield, time, peak pressure, why it stopped, curve) and lets your scenes wake the machine up, put it to sleep, load a profile, tare the scale, stop it, and, if you allow it, start an espresso, hot water, a flush or steam.

Typical uses: wake the machine up when your alarm rings so it is hot when you come down, put it to sleep when the house is empty, get a message when the water tank is empty, log every shot, show the curve of the last shot on the dashboard.

A Decent machine talks Bluetooth or USB to its tablet: Gladys reaches it through **Decaid**, the open source app of Decent Espresso (formerly REA / Streamline Bridge), which publishes a REST and WebSocket API on your network. No account, no cloud.

## Prerequisites

- Gladys Assistant 5.3.0 or later.
- A Decent Espresso machine connected to Decaid, running on its tablet or on a computer (Android, Linux, macOS, Windows), on the same network as Gladys. Keep Decaid open: when the app is closed or the tablet asleep, Gladys cannot reach the machine.
- The IP address of the tablet or computer running Decaid (Decaid shows it in its settings; giving the tablet a fixed address in your router helps).
- Optional: a scale connected to Decaid (Decent Scale, Bookoo, Acaia…), for the weight and the tare.

## Configuration

1. **Address of Decaid**: the IP address of the tablet or computer, for example `192.168.1.40` (port 8080 when you leave it out). Several machines, each with its own Decaid: addresses separated by commas. Decaid announces nothing on the network, so there is no automatic discovery.
2. **Allow starting water**: off by default. Gladys can always wake the machine up, put it to sleep, stop it, tare the scale and load a profile; an espresso, hot water, a flush or steam make water flow, so they need this switch. Turn it on only if you prepare the cup, the coffee or the jug before your scenes start the machine.
3. **Language of the texts**: the language of the feature names and of the texts given to scenes. Automatic follows the language of the last widget shown.
4. Press **Test the connection**: it shows, for each Decaid, its version, the machine connected to it, its status, the number of profiles and of shots, or why it does not answer.

## Usage

### Devices

Open **Discover**: the machine connected to Decaid becomes a Gladys device, named after its model ("Decent DE1Pro"). Its device appears once Decaid has seen the machine; it stays offered while the machine is off.

| Feature                  | Meaning                                                                       |
| ------------------------ | ----------------------------------------------------------------------------- |
| Status                   | Ready, Heating, Espresso, Hot water, Flushing, Steaming, Asleep, Needs water… |
| Awake                    | Switch: on wakes the machine up, off puts it to sleep (no water flows)        |
| Loaded profile           | The profile the next espresso will run                                        |
| Group temperature        | °C                                                                            |
| Steam heater temperature | °C                                                                            |
| Pressure                 | bar, live during an espresso                                                  |
| Scale (g)                | The weight on the scale connected to Decaid, to the gram                      |
| Water level (mm)         | The height of water in the tank, as the machine measures it                   |
| Last shot (g)            | The yield of the last shot                                                    |
| Last shot duration       | Seconds, from the preinfusion to the end of the pour                          |
| Shots made               | The number of shots saved by Decaid                                           |

While water flows the values are sent every 5 seconds; at rest, every minute. A change of status is sent at once.

### Dashboard widgets

![Generated illustration of the three widgets: the Decent machine with its tiles, status and buttons, the curve of the last shot, and the profiles of Decaid — not a screenshot](https://raw.githubusercontent.com/William-De71/gladys-decent-espresso/main/docs/assets/widgets.en.png)

- **Decent machine**: group temperature (steam temperature while steaming), pressure and scale, the status, the loaded profile, the water tank and the last shot; buttons **Wake up** or **Sleep**, **Tare** (with a scale), **Load a profile** (pick it in a list) and **Espresso** (when allowed, with a confirmation) or **Stop** while water flows.
- **Last shot**: the curve of the last shot (pressure, flow and weight; the weight is divided by 10 to share the scale), its yield, time and peak pressure.
- **Espresso profiles**: the profiles of Decaid, the loaded one first, with their target weight, number of steps and author, and a **Load a profile** button.

Each widget can be tied to one machine (setting "Machine"); empty, it shows the first one.

### Scenes

Triggers:

- **Shot started**: preinfusion or pour begins.
- **Shot finished**: the shot is over and saved by Decaid, with its profile, yield (g), time (s), peak pressure (bar), the reason it stopped (`targetWeight`, `targetVolume`, `appStop`, `machineEnded`…) and a ready-made summary ("Default: 36.4 g in 30 s, up to 9.1 bar.").
- **Water tank empty**: the machine stops and asks for water.
- **Machine error**: the machine reports an error, with its code (`errorTSensor`, `errorWLevel`…).
- **Connection lost or back**: Decaid stops answering for 90 seconds (app closed, tablet asleep, Wi-Fi) or answers again.

Actions: **Wake up**, **Put to sleep**, **Start** (espresso, hot water, flush or steam; needs "Allow starting water"), **Stop** (does nothing at rest), **Load a profile** (by its title, or the beginning of it), **Tare the scale** and **Read the last shot** (for a message or a spoken answer).

Examples:

- Weekdays at 6:30 → Wake up → Load a profile "Default".
- When the house becomes empty → Put to sleep.
- When the water tank is empty → send "Fill the tank of the coffee machine" to your phone.
- When a shot is finished → send `{{triggerEvent.data.summary}}` to your phone.

### Transport

Local only: the integration reaches Decaid on port 8080 of your network, reads it over its REST API and receives its live streams over WebSocket (machine snapshots, water levels, shot sequencer, scale, devices, workflow). The API of Decaid has no password: anyone on your network can drive the machine, with or without Gladys.

## Troubleshooting

- **"Type the address of the tablet or computer running Decaid"**: the address field is empty.
- **"Decaid does not answer right now"**: the app is closed, the tablet asleep or its address changed. Open Decaid, keep the screen on or give the tablet a fixed address; the integration reconnects by itself.
- **"Machine not connected"**: Decaid runs but the machine is off or not connected to it (Bluetooth or USB). Connect it in Decaid.
- **"Starting from Gladys is off"**: turn on "Allow starting water" in the configuration.
- **"Decaid refused … No scale detected"**: Decaid is set to block an espresso without a scale. Connect the scale or change this setting in Decaid.
- **Start does nothing**: on machines with a group head controller (GHC), the firmware may accept a start only from the group head.
- **The weight looks wrong**: tare the scale (button **Tare**) with an empty cup.
- To report a problem: the versions of Gladys, of Decaid and of the integration, the result of "Test the connection" and the logs of the integration (Integrations → Decent Espresso).
