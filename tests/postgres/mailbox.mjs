// Loopback-only SMTP inbox for the isolated Auth browser fixture.
import { createServer } from "node:net";

export async function mailbox() {
  const messages = [];
  const server = createServer((socket) => {
    socket.setEncoding("utf8");
    socket.write("220 localhost ESMTP\r\n");
    let buffer = "";
    let message = null;
    socket.on("data", (data) => {
      buffer += data;
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (message !== null) {
          if (line !== ".") {
            message.push(line);
            continue;
          }
          messages.push(message.join("\n"));
          message = null;
        } else if (line === "DATA") {
          message = [];
          socket.write("354 Send message\r\n");
          continue;
        } else if (line === "QUIT") {
          socket.end("221 Goodbye\r\n");
          return;
        }
        socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, messages, port: server.address().port };
}
