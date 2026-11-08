import { useEffect, useState } from "react";
import "./App.css";

function App() {
  const [status, setStatus] = useState("Connecting...");
  const [application, setApplication] = useState("");

  useEffect(() => {
    fetch("http://localhost:8080/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend returned an error");
        }
        return response.json();
      })
      .then((data) => {
        setStatus(data.status);
        setApplication(data.application);
      })
      .catch((error) => {
        console.error(error);
        setStatus("Connection failed");
      });
  }, []);

  return (
    <main>
      <h1>3D Chess Game</h1>
      <h2>Frontend: React</h2>
      <p>Backend status: {status}</p>
      <p>Application: {application}</p>
    </main>
  );
}

export default App;
