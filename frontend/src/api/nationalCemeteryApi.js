import API from "./api";

export const getNationalCemeteries = async (params = {}) => {
  const res = await API.get("/national-cemetery", {
    params: {
      keyword: params.keyword || "",
      category: params.category || "all",
    },
  });

  return res.data;
};
