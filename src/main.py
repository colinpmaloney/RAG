from RagCall import RagCall


if __name__ == "__main__":
    caller = RagCall()
    query = input("\nWhat would you like to know?\n")
    caller.run(query)
