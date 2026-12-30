tools = [
    {
        "toolSpec": {
            "name": "wikipedia_search",
            "description": "Supplement missing information from the document corpus with a web scraped wikipedia article.",
            "inputSchema": {
                "json": {
                    "type": "object",
                    "properties": {
                        "topic": {
                            "type": "string",
                            "description": "The topic for the Wikipedia Article that you want to learn about. Example topics are Muse, Fable 6."
                        }
                    },
                    "required": [
                        "topic"
                    ]
                }
            }
        }
    }
]
