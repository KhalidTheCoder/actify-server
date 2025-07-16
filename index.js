const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const app = express();
const port = process.env.PORT || 3000;
require("dotenv").config();

var admin = require("firebase-admin");

const decoded = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString(
  "utf8"
);

var serviceAccount = JSON.parse(decoded);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const verifyFirebaseToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).send({ message: "Unauthorized: No token" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decodedUser = await admin.auth().verifyIdToken(token);

    req.user = decodedUser;
    next();
  } catch (error) {
    res.status(403).send({ message: "Forbidden: Invalid token" });
  }
};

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
    const newsletterCollection = client.db("actifyDB").collection("newsLetter");

    app.post("/newsletter", async (req, res) => {
      const newsLetterEmail = req.body;
      const result = await newsletterCollection.insertOne(newsLetterEmail);
      res.send(result);
    });

    //event related api
    app.post("/events", verifyFirebaseToken, async (req, res) => {
      if (!req.user?.email) {
        return res
          .status(403)
          .send({ message: "User email not found in token" });
      }

      const newEvent = req.body;
      newEvent.email = req.user.email;
      const result = await eventCollection.insertOne(newEvent);
      res.send(result);
    });

    app.get("/events/upcoming", async (req, res) => {
      const today = new Date().toISOString().split("T")[0];
      const { type, search } = req.query;

      const filter = {
        date: { $gte: today },
      };

      if (type && type !== "All") {
        filter["event-type"] = type;
      }

      if (search) {
        filter.title = { $regex: search, $options: "i" };
      }

      const events = await eventCollection
        .find(filter)
        .sort({ date: 1 })
        .toArray();

      res.send(events);
    });

    app.get("/events/:id", async (req, res) => {
      const id = req.params.id;
      const event = await eventCollection.findOne({ _id: new ObjectId(id) });
      res.send(event);
    });

    app.post("/joined-events", verifyFirebaseToken, async (req, res) => {
      const { eventId, userEmail } = req.body;

      if (userEmail !== req.user.email) {
        return res
          .status(403)
          .send({ message: "Unauthorized: Email mismatch" });
      }

      const alreadyJoined = await joinedEventsCollection.findOne({
        eventId,
        userEmail,
      });

      if (alreadyJoined) {
        return res.status(409).send({ message: "Already joined." });
      }

      const result = await joinedEventsCollection.insertOne(req.body);
      res.send({ message: "Joined successfully!", result });
    });

    app.get("/joined-events", verifyFirebaseToken, async (req, res) => {
      const userEmail = req.user.email;

      const events = await joinedEventsCollection
        .find({ userEmail })
        .sort({ joinedAt: 1 })
        .toArray();
      res.send(events);
    });

    app.get("/manage/events", verifyFirebaseToken, async (req, res) => {
      const email = req.user.email;

      const events = await eventCollection
        .find({ email })
        .sort({ date: 1 })
        .toArray();

      res.send(events);
    });

    app.put("/events/:id", verifyFirebaseToken, async (req, res) => {
      const id = req.params.id;
      const updatedData = req.body;

      try {
        const event = await eventCollection.findOne({ _id: new ObjectId(id) });

        if (!event) {
          return res.status(404).send({ message: "Event not found." });
        }

        if (event.email !== req.user.email) {
          return res
            .status(403)
            .send({ message: "You can only update your own events." });
        }

        const result = await eventCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: updatedData }
        );

        res.send({ message: "Event updated successfully.", result });
      } catch (error) {
        console.error("Error updating event:", error);
        res.status(500).send({ message: "Internal server error." });
      }
    });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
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
