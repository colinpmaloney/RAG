"""Hide the <thinking>...</thinking> notes some models write before a tool call."""


class ThinkingFilter:
    OPEN, CLOSE = "<thinking>", "</thinking>"

    def __init__(self):
        self.buffer = ""
        self.hidden = False

    def feed(self, text: str) -> str:
        """Take the next piece of a stream and return what is safe to show."""
        self.buffer += text
        visible = ""
        while True:
            tag = self.CLOSE if self.hidden else self.OPEN
            before, found, after = self.buffer.partition(tag)
            if not found:
                break
            if not self.hidden:
                visible += before
            self.buffer, self.hidden = after, not self.hidden

        # Hold back an ending that could be the start of a tag.
        held = next((n for n in range(len(tag) - 1, 0, -1)
                     if self.buffer.endswith(tag[:n])), 0)
        ready = self.buffer[:len(self.buffer) - held]
        self.buffer = self.buffer[len(ready):]
        return visible if self.hidden else visible + ready

    def flush(self) -> str:
        rest, self.buffer = self.buffer, ""
        return "" if self.hidden else rest
