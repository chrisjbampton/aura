# Responsibility: the error raised for a spec the generator cannot build, naming where in the spec it is.


class SpecError(Exception):
    def __init__(self, where: str, message: str):
        super().__init__(f"{where}: {message}")
