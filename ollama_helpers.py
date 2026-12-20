from ollama import chat, ChatResponse

MODEL = "granite4.2:8b"
CONTEXT = 8192


def call_model(content: str) -> ChatResponse:
    print("Calling Model")
    response = chat(
        model=MODEL,
        messages=[{
            'role': 'user',
            'content': content
        }],
        options={'num_ctx': CONTEXT},
        stream=True
    )
    print("Model Streaming Started")

    return response
