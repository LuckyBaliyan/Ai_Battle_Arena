import app from "./src/app.js";
import { connectDB } from "./src/config/db.js";



connectDB();

app.listen(3000, () => {
      console.log("surver is running at port 3000!");
});