"use client";

import { useContext } from "react";
import { UsersContext } from "../Contexts/UsersContext";
import "./home.css";
import Header from "../Components/General/Header";
import StudentHome from "../Components/Student/StudentHome";
import ProtectedRoute from "../Components/General/ProtectedRoute";

export default function HomePage() {
    const { currentUser } = useContext(UsersContext);

    return (
        <ProtectedRoute>
            <div className="container-fluid">

                <Header
                    title={`${currentUser?.role} Dashboard`}
                    desc={
                        currentUser?.role === "Student"
                            ? `Welcome back, ${currentUser?.name}`
                            : `Welcome back, Dr. ${currentUser?.name}`
                    }
                    page={currentUser?.role === "Admin" ? "Admin" : ""}
                />

                <hr className="m-0" />

                {currentUser?.role === "Student" && <StudentHome />}
            

            </div>
        </ProtectedRoute>
    );
}