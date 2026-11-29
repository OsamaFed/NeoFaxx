export const sendSuccess = (res, data, message = "Success", status = 200) => {
  res.status(status).json({
    status: "success",
    message,
    data
  })
}
