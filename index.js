const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const app = express();
const port = process.env.PORT || 3000;
require("dotenv").config();

var admin = require("firebase-admin");

var serviceAccount = require("./actify-firebase-key.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.snqhtaz.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    const eventCollection = client.db("actifyDB").collection("events");
    const joinedEventsCollection = client
      .db("actifyDB")
      .collection("joinedEvents");

    //event related api
    app.post("/events", async (req, res) => {
      const newEvent = req.body;
      const result = await eventCollection.insertOne(newEvent);
      res.send(result);
    });

    app.get("/events/upcoming", async (req, res) => {
      const today = new Date();

      try {
        const events = await eventCollection
          .find({
            date: { $gte: today.toISOString().split("T")[0] },
          })
          .sort({ date: 1 })
          .toArray();

        res.send(events);
      } catch (error) {
        res.status(500).send({ message: "Error fetching events", error });
      }
    });

    app.get("/events/:id", async (req, res) => {
      const id = req.params.id;
      const event = await eventCollection.findOne({ _id: new ObjectId(id) });
      res.send(event);
    });

    app.post("/joined-events", async (req, res) => {
      const { eventId, userEmail } = req.body;

      try {
        const alreadyJoined = await joinedEventsCollection.findOne({
          eventId,
          userEmail,
        });

        if (alreadyJoined) {
          return res.status(409).send({ message: "Already joined." });
        }

        const result = await joinedEventsCollection.insertOne(req.body);
        res.send({ message: "Joined successfully!", result });
      } catch (err) {
        res.status(500).send({ message: "Something went wrong." });
      }
    });

    app.get("/joined-events", async (req, res) => {
      const userEmail = req.query.email;
      try {
        const events = await joinedEventsCollection
          .find({ userEmail })
          .sort({ joinedAt: 1 })
          .toArray();
        res.send(events);
      } catch (error) {
        res
          .status(500)
          .send({ message: "Failed to fetch joined events", error });
      }
    });

    app.get("/manage/events", async (req, res) => {
      const email = req.query.email;

      try {
        const events = await eventCollection
          .find({ email })
          .sort({ date: 1 })
          .toArray();

        res.send(events);
      } catch (err) {
        res.status(500).send({ message: "Something went wrong", error: err });
      }
    });

    app.put("/events/:id", async (req, res) => {
      const id = req.params.id;
      const updatedData = req.body;

      try {
        const result = await eventCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: updatedData }
        );

        if (result.matchedCount === 0) {
          return res.status(404).send({ message: "Event not found." });
        }

        res.send({ message: "Event updated successfully.", result });
      } catch (error) {
        res.status(500).send({ message: "Failed to update event", error });
      }
    });

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.listen(port, () => {
  console.log(`Actify App listening on port ${port}`);
});
