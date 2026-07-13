<?php
	include_once("../connections/connection.php");	
	//get variables
		$studid = $_GET['regno'];
		
		if($studid =='')
		{
			header("Location: disciplin1.php"); exit;
		}
	
		// get student details
		$get_student = mysql_query("SELECT studid,regno, title, lname, mname, fname, doa, dob, t1.sex, t6.class,
				academic_year, t1.class as cd, t1.deptid, t7.clfd, t1.cfid
				from schoolinfo.student_tb as t1
				left JOIN schoolinfo.class as t6 on t6.cid = t1.class
				left JOIN schoolinfo.classified_class as t7 on t7.cfid = t1.cfid
				
				where t1.studid ='$studid'");
	
		$row_student = mysql_fetch_array($get_student);
	// get department from department table
		/*$qudepart = mysql_query("SELECT deptid, dept_name from schoolinfo.department as t1
								WHERE type ='ACADEMIC' and levelid = '$gtlevel'");*/
		//get region
		$qu_region = mysql_query("SELECT regionid, region from schoolinfo.region");
		

	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Disciplinary</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>





</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		<tr>
                                        
                                        		
                                                
       
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENT DISCIPLINARY RECORD</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter the admission details of student</td> </tr>
                                                            
      <form name="frm2" action="disciplinconf.php" method="post">                                                     
      <tr>
       <td class="gred">Student ID.</td> <td><?php  echo $row_student['regno']; ?>
       
       <input type="hidden" name="studid" value="<?php echo $row_student['studid']; ?>" />
       <input type="hidden" name="cid" value="<?php  echo $row_student['cd']; ?>" />
       </td> <td rowspan="4" style="color:#0C6;" align="right"><img src="../admission/viewpics.php?id=<?php echo $row_student['studid'];?>" alt="student picture" 
                height="150" width="150" id="pics"/></td></tr>
          
                                                    
        <tr>
           <td class="gred">Surname</td> <td>
             <?php  echo $row_student['lname']; ?>
           </td> </tr>
       <tr>
     		<td class="gred">First Name</td> <td >
            <?php  echo $row_student['fname']; ?>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td >
     <?php  echo $row_student['mname']; ?>
      </td></tr>
         
  
      
         <tr>
           <td class="gred">Form</td> <td colspan="2">
           
             <?php echo $row_student['class'] . ' '. $row_student['clfd']; ?>
             
            
            
           </td></tr>
      <tr>
        <td style="color:#09C; font-weight:bold;" colspan="3" align="center">Disciplinary Information
          <hr style="color:#2A1FFF" />
          </td>
      </tr>
         <tr>
      	<td class="gred">
        Punishment Type
        </td>
        <td colspan="2">
         <select name="punish"  required= "required">
             <option value=""> --Select punishment-- </option>
             
             <?php
			 $queytype  = mysql_query("SELECT pid, punishment from schoolinfo.punishment order by punishment") or die(mysql_error());
		  while($rowdept = mysql_fetch_array($queytype))
		  {
		 ?>
             <option value="<?php  echo $rowdept['pid'];?>"> <?php  echo $rowdept['punishment'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select> 
  
  			&nbsp;&nbsp;&nbsp;
            Date: 
            <input type="text" name="fdate" size="20" required ="required" id="date1" />
        </td>
        </tr>
         <tr>
        <td class="gred">
      Reason</td>
      
        <td colspan="2">
          	 <select name="reason"  required= "required">
             <option value=""> --Select Reason-- </option>
             
             <?php
			 $queytype  = mysql_query("SELECT rid, reason from schoolinfo.punishment_reason order by reason") or die(mysql_error());
		  while($rowdept = mysql_fetch_array($queytype))
		  {
		 ?>
             <option value="<?php  echo $rowdept['rid'];?>"> <?php  echo $rowdept['reason'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
           </td>
      </tr>
      
        
      <tr> 
      	<td class="gred"> Remarks</td>
        <td colspan="2">
       		<select name="remark"  required= "required">
             <option value=""> --Select Remarks-- </option>
             
             <?php
			 $queytype  = mysql_query("SELECT mkid, remarks from schoolinfo.punishment_remark order by remarks") or die(mysql_error());
		  while($rowdept = mysql_fetch_array($queytype))
		  {
		 ?>
             <option value="<?php  echo $rowdept['mkid'];?>"> <?php  echo $rowdept['remarks'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
        </td>
      </tr>  
        <tr id='bgg'><td></td> <td></td> <td>
          <input type="submit" class="ui-corner-all" id='send' name="send"  value='send'/>
        </td></tr>
                                                          
                 </form>
                                                    </table>
                                                
                                                
         
</td>

                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>