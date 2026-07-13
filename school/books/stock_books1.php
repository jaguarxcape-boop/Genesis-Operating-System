<?php
include_once("../connections/connection.php");	
	
	// get level from database
		$queylevel = mysql_query("select type, type_name from schoolmt.mat_type");


?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Stock Materials</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
          
                                                
                                                
                                                <td width="58%" class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;"><span class="ui-corner-top" style="padding:1%;">STOCK SCHOOL ITEMS</span></td> 
                                               		  </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please select type of material</td> </tr>
                                                            
           <form name="frm" action="stock_books.php" method="post">
         
     <tr>
       <td width="20%" class="gred">Material Type
         <div style="color:#F00; float:right; font-size:16px" >* </div>
         </td> <td colspan="2">
           <select name="mat_t"  required= "required">
             <option value=""> --Select Material Type-- </option>
             
             <?php
		  while($rowdept = mysql_fetch_array($queylevel))
		  {
		 ?>
             <option value="<?php  echo $rowdept['type'];?>"> <?php  echo $rowdept['type_name'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
              &nbsp;&nbsp;&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp;&nbsp;&nbsp;
              Session 
               <select name="session" required= "required">
             <option value=""> -- Session --</option>
             <?php
		   $tr_qu = mysql_query("select next_session from schoolinfo.academic_year 
									order by next_session desc
									limit 3 ");
			while($yr = mysql_fetch_array($tr_qu))
			{
		   ?>
             <option value="<?php echo $yr['next_session']; ?>" > <?php echo $yr['next_session']; ?> </option>
             <?php
			}
			?>
           </select>
         </td></tr>
                                                            <tr id='bgg'><td></td> <td width="59%">
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send1"  value='send'/>
                                                            </td> <td width="21%"></td></tr>
       </form>        
       
       
       <tr> 
       <td colspan="3">&nbsp;</td>
       </tr>
                                                    </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
</td>
                                                
   
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    <div id="footer_bottom"></div>
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>